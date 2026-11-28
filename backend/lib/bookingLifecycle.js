const Booking = require('../models/Booking');
const lock = require('./vehicleLock');
const rules = require('./bookingRules');
const { both, notify } = require('./notify');
let running = false;
async function settle(b, session) {
  const now = new Date();
  let changed = false;
  if (rules.expired(b, now)) {
    b.status = 'Expired';
    changed = true;
    await both(
      b,
      'Rental request expired',
      'The rental request expired before it was approved. These dates are available again.',
      session,
    );
  } else if (b.status === 'Confirmed' && b.endDate <= now) {
    b.status = 'Completed';
    changed = true;
    await both(
      b,
      'Rental completed',
      'Your rental period has ended. View the booking for its details.',
      session,
    );
  }
  if (
    b.changeRequest?.status === 'Pending' &&
    (b.startDate <= now || b.changeRequest.startDate <= now || b.changeRequest.expiresAt <= now)
  ) {
    b.changeRequest.status = 'Expired';
    changed = true;
    await notify(
      b.renter,
      'Date change expired',
      'The proposed date change expired. The original booking remains in effect unless it has ended.',
      '/bookings',
      session,
    );
  }
  if (changed) await b.save({ session });
  return b;
}
async function sweep() {
  if (running) return;
  running = true;
  try {
    const cutoff = new Date(Date.now() - 86400000),
      now = new Date();
    const candidates = await Booking.find({
      $or: [
        {
          status: 'Pending',
          $or: [
            { expiresAt: { $lte: now } },
            { startDate: { $lte: now } },
            { expiresAt: { $exists: false }, createdAt: { $lte: cutoff } },
          ],
        },
        { status: 'Confirmed', endDate: { $lte: now } },
        {
          'changeRequest.status': 'Pending',
          $or: [{ 'changeRequest.expiresAt': { $lte: now } }, { startDate: { $lte: now } }],
        },
      ],
    })
      .select('_id vehicle')
      .limit(200);
    for (const item of candidates) {
      try {
        await lock(item.vehicle, async (v, session) => {
          const b = await Booking.findById(item._id).session(session);
          if (b) await settle(b, session);
        });
      } catch (e) {
        if (e.status !== 404) console.error('Booking lifecycle update failed:', e.name);
      }
    }
  } finally {
    running = false;
  }
}
function startScheduler() {
  sweep().catch((e) => console.error('Booking lifecycle:', e.name));
  const timer = setInterval(
    () => sweep().catch((e) => console.error('Booking lifecycle:', e.name)),
    60000,
  );
  timer.unref();
  return timer;
}
module.exports = { settle, sweep, startScheduler };
