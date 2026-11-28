const { fail } = require('./http');
const HOURS = 24 * 60 * 60 * 1000;
function active(now = new Date()) {
  return {
    $or: [
      { status: 'Confirmed', endDate: { $gt: now } },
      {
        status: 'Pending',
        startDate: { $gt: now },
        $or: [
          { expiresAt: { $gt: now } },
          { expiresAt: { $exists: false }, createdAt: { $gt: new Date(+now - HOURS) } },
        ],
      },
    ],
  };
}
function overlap(vehicle, start, end, exclude) {
  return {
    vehicle,
    startDate: { $lt: end },
    endDate: { $gt: start },
    ...active(),
    ...(exclude ? { _id: { $ne: exclude } } : {}),
  };
}
function dates(startDate, endDate) {
  if (typeof startDate !== 'string' || typeof endDate !== 'string')
    throw fail(400, 'Choose pickup and return dates.');
  const start = new Date(startDate),
    end = new Date(endDate);
  if (!Number.isFinite(+start) || !Number.isFinite(+end) || start <= new Date() || end <= start)
    throw fail(400, 'Choose valid future rental dates.');
  if (end - start > 365 * HOURS) throw fail(400, 'A rental cannot exceed 365 days.');
  return { start, end, totalDays: Math.ceil((end - start) / HOURS) };
}
function expiry(start) {
  return new Date(Math.min(Date.now() + HOURS, +start));
}
function expired(b, now = new Date()) {
  return (
    b.status === 'Pending' &&
    (+b.startDate <= +now || +(b.expiresAt || new Date(+b.createdAt + HOURS)) <= +now)
  );
}
function refund(b) {
  if (b.payment?.status === 'Paid') {
    b.payment.status = 'Refunded';
    b.payment.refundedAt = new Date();
  }
}
module.exports = { active, overlap, dates, expiry, expired, refund };
