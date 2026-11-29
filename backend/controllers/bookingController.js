const Booking = require('../models/Booking');
const Vehicle = require('../models/Vehicle');
const lock = require('../lib/vehicleLock');
const { wrap, fail, validId } = require('../lib/http');
const rules = require('../lib/bookingRules');
const { sweep } = require('../lib/bookingLifecycle');
const { notify, both } = require('../lib/notify');
function available(v) {
  if (v.listingType !== 'Rent' || v.status !== 'Available' || v.moderationStatus === 'Hidden')
    throw fail(409, 'This vehicle is not available for rental.');
}
async function get(id) {
  const b = await Booking.findById(id);
  if (!b) throw fail(404, 'Booking not found');
  return b;
}
exports.createBooking = wrap(async (req, res) => {
  const { vehicleId, startDate, endDate } = req.body;
  if (!validId(vehicleId)) throw fail(400, 'Choose a valid vehicle.');
  const { start, end, totalDays } = rules.dates(startDate, endDate);
  const booking = await lock(vehicleId, async (v, session) => {
    await require('../lib/activeAccount')(req.user.id, session);
    await require('../lib/activeAccount')(v.seller, session);
    available(v);
    if (String(v.seller) === req.user.id) throw fail(400, 'You cannot rent your own vehicle.');
    if (await Booking.exists(rules.overlap(v._id, start, end)).session(session))
      throw fail(409, 'These dates overlap another reservation. Choose different dates.');
    const [b] = await Booking.create(
      [
        {
          vehicle: v._id,
          renter: req.user.id,
          owner: v.seller,
          startDate: start,
          endDate: end,
          totalDays,
          totalPrice: totalDays * v.price,
          dailyRate: v.price,
          expiresAt: rules.expiry(start),
        },
      ],
      { session },
    );
    await notify(
      b.owner,
      'New rental request',
      `A renter requested ${v.title}. Review the dates within 24 hours or before pickup.`,
      '/bookings?view=received',
      session,
    );
    await notify(
      b.renter,
      'Rental request sent',
      `Your request for ${v.title} is awaiting the owner's approval.`,
      '/bookings',
      session,
    );
    return b;
  });
  res.status(201).json({ message: 'Rental request submitted', booking });
});
exports.getMyBookings = wrap(async (req, res) => {
  await sweep();
  res.json(
    await Booking.find({ renter: req.user.id })
      .populate('vehicle')
      .populate('owner', 'name email phone')
      .sort({ createdAt: -1 }),
  );
});
exports.getReceivedBookings = wrap(async (req, res) => {
  await sweep();
  res.json(
    await Booking.find({ owner: req.user.id })
      .populate('vehicle')
      .populate('renter', 'name email phone')
      .sort({ createdAt: -1 }),
  );
});
exports.updateBookingStatus = wrap(async (req, res) => {
  await sweep();
  const existing = await get(req.params.id),
    status = req.body.status;
  if (!['Confirmed', 'Rejected', 'Completed'].includes(status))
    throw fail(400, 'Invalid booking status.');
  const booking = await lock(existing.vehicle, async (v, session) => {
    const b = await Booking.findById(existing._id).session(session);
    if (String(b.owner) !== req.user.id)
      throw fail(403, 'Only this vehicle’s owner can review the request.');
    if (status === 'Completed') {
      if (b.status !== 'Confirmed' || b.endDate > new Date())
        throw fail(409, 'Only ended confirmed bookings can be completed.');
    } else if (b.status !== 'Pending' || rules.expired(b))
      throw fail(409, 'Only unexpired pending requests can be reviewed.');
    if (status === 'Confirmed') {
      available(v);
      if (
        await Booking.exists(rules.overlap(v._id, b.startDate, b.endDate, b._id)).session(session)
      )
        throw fail(409, 'Another booking now overlaps these dates.');
    }
    b.status = status;
    await b.save({ session });
    await both(
      b,
      'Rental ' + status.toLowerCase(),
      `The rental request for ${v.title} was ${status.toLowerCase()}.`,
      session,
    );
    return b;
  });
  res.json({ booking });
});
exports.cancelBooking = wrap(async (req, res) => {
  await sweep();
  const existing = await get(req.params.id);
  const booking = await lock(existing.vehicle, async (v, session) => {
    const b = await Booking.findById(existing._id).session(session),
      renter = String(b.renter) === req.user.id,
      owner = String(b.owner) === req.user.id;
    if ((!renter && !owner) || (b.status === 'Pending' && !renter))
      throw fail(403, 'You cannot cancel this booking.');
    if (!['Pending', 'Confirmed'].includes(b.status) || b.startDate <= new Date())
      throw fail(409, 'Only upcoming pending or confirmed rentals can be cancelled.');
    b.status = 'Cancelled';
    rules.refund(b);
    if (b.changeRequest?.status === 'Pending') b.changeRequest.status = 'Cancelled';
    await b.save({ session });
    await both(
      b,
      'Rental cancelled',
      `${v.title} was cancelled. Any recorded payment has been reversed. No real money was involved.`,
      session,
    );
    return b;
  });
  res.json({ booking });
});
exports.requestReschedule = wrap(async (req, res) => {
  await sweep();
  const existing = await get(req.params.id),
    { start, end, totalDays } = rules.dates(req.body.startDate, req.body.endDate);
  const booking = await lock(existing.vehicle, async (v, session) => {
    const b = await Booking.findById(existing._id).session(session);
    if (String(b.renter) !== req.user.id)
      throw fail(403, 'Only the renter can request different dates.');
    if (b.status !== 'Confirmed' || b.startDate <= new Date())
      throw fail(409, 'Date changes are available for upcoming confirmed rentals.');
    if (b.changeRequest?.status === 'Pending' && b.changeRequest.expiresAt > new Date())
      throw fail(409, 'You already have a date change awaiting review.');
    if (+start === +b.startDate && +end === +b.endDate) throw fail(400, 'Choose different dates.');
    available(v);
    if (await Booking.exists(rules.overlap(v._id, start, end, b._id)).session(session))
      throw fail(409, 'The proposed dates overlap another reservation.');
    const rate = b.dailyRate ?? b.totalPrice / b.totalDays;
    b.changeRequest = {
      startDate: start,
      endDate: end,
      totalDays,
      totalPrice: totalDays * rate,
      requestedAt: new Date(),
      expiresAt: new Date(Math.min(Date.now() + 86400000, +b.startDate, +start)),
      status: 'Pending',
    };
    await b.save({ session });
    await notify(
      b.owner,
      'Date change requested',
      `The renter proposed new dates for ${v.title}. The original dates remain reserved until you approve.`,
      '/bookings?view=received',
      session,
    );
    return b;
  });
  res.json({ booking });
});
exports.reviewReschedule = wrap(async (req, res) => {
  await sweep();
  const existing = await get(req.params.id),
    decision = req.body.decision;
  if (!['Approve', 'Reject'].includes(decision)) throw fail(400, 'Choose Approve or Reject.');
  const booking = await lock(existing.vehicle, async (v, session) => {
    const b = await Booking.findById(existing._id).session(session);
    if (String(b.owner) !== req.user.id) throw fail(403, 'Only the owner can review date changes.');
    const proposal = b.changeRequest;
    if (
      b.status !== 'Confirmed' ||
      b.startDate <= new Date() ||
      proposal?.status !== 'Pending' ||
      proposal.expiresAt <= new Date()
    )
      throw fail(409, 'This date change is no longer awaiting review.');
    if (decision === 'Approve') {
      available(v);
      if (proposal.startDate <= new Date()) throw fail(409, 'These dates are in the past.');
      if (
        await Booking.exists(
          rules.overlap(v._id, proposal.startDate, proposal.endDate, b._id),
        ).session(session)
      )
        throw fail(409, 'These dates have since been reserved by someone else.');
      if (b.payment?.status === 'Paid' && b.totalPrice !== proposal.totalPrice) {
        b.paymentHistory.push({
          ...b.toObject().payment,
          status: 'Refunded',
          refundedAt: new Date(),
        });
        b.payment = { status: 'Unpaid', mode: 'Demo', amount: 0, currency: 'EGP', reference: '' };
      }
      b.startDate = proposal.startDate;
      b.endDate = proposal.endDate;
      b.totalDays = proposal.totalDays;
      b.totalPrice = proposal.totalPrice;
      proposal.status = 'Approved';
    } else proposal.status = 'Rejected';
    await b.save({ session });
    await both(
      b,
      'Date change ' + (decision === 'Approve' ? 'approved' : 'rejected'),
      decision === 'Approve'
        ? 'Your rental dates were updated. If the total changed, any previous payment was reversed; open checkout for the new amount.'
        : 'The date change was rejected. Your original rental dates remain reserved.',
      session,
    );
    return b;
  });
  res.json({ booking });
});
exports.getCheckout = wrap(async (req, res) => {
  await sweep();
  const b = await Booking.findById(req.params.id).populate('vehicle').populate('owner', 'name');
  if (!b) throw fail(404, 'Booking not found');
  if (String(b.renter) !== req.user.id) throw fail(403, 'Only the renter can open this checkout');
  res.json({ booking: b, demo: true });
});
exports.demoPayment = wrap(async (req, res) => {
  await sweep();
  const existing = await get(req.params.id);
  if (String(existing.renter) !== req.user.id)
    throw fail(403, 'Only the renter can pay for this booking');
  if (req.body.confirmDemo !== true) throw fail(400, 'Confirm that no real money will be charged.');
  if (existing.payment?.status === 'Paid')
    return res.json({ payment: existing.payment, demo: true });
  const payment = await lock(existing.vehicle, async (v, session) => {
    const b = await Booking.findById(existing._id).session(session);
    if (b.payment?.status === 'Paid') return b.payment;
    if (b.status !== 'Confirmed') throw fail(409, 'Only confirmed rentals can be paid.');
    if (b.endDate <= new Date()) throw fail(409, 'This rental has already ended.');
    b.payment = {
      status: 'Paid',
      mode: 'Demo',
      currency: 'EGP',
      amount: b.totalPrice,
      reference: 'DEMO-' + require('crypto').randomUUID().toUpperCase(),
      paidAt: new Date(),
    };
    await b.save({ session });
    await both(
      b,
      'Payment recorded',
      `A sandbox payment of EGP ${b.totalPrice.toLocaleString('en-US')} was recorded for ${v.title}. No real money was charged.`,
      session,
    );
    return b.payment;
  });
  res.json({ payment, demo: true });
});
exports.availability = wrap(async (req, res) => {
  const vehicle = await Vehicle.findById(req.params.id);
  if (!vehicle || vehicle.moderationStatus === 'Hidden') throw fail(404, 'Vehicle not found');
  if (vehicle.listingType !== 'Rent') throw fail(400, 'This is not a rental listing.');
  const from = req.query.from ? new Date(req.query.from) : new Date(),
    to = req.query.to ? new Date(req.query.to) : new Date(Date.now() + 366 * 86400000);
  if (!Number.isFinite(+from) || !Number.isFinite(+to) || to <= from || to - from > 732 * 86400000)
    throw fail(400, 'Choose a date window of up to two years.');
  let exclude;
  if (req.query.exclude) {
    if (!validId(req.query.exclude)) throw fail(400, 'Invalid booking.');
    const b = await Booking.findById(req.query.exclude);
    if (
      !b ||
      !req.user ||
      String(b.vehicle) !== String(vehicle._id) ||
      ![String(b.renter), String(b.owner)].includes(req.user.id)
    )
      throw fail(403, 'You cannot exclude this booking.');
    exclude = b._id;
  }
  const intervals = await Booking.find(rules.overlap(vehicle._id, from, to, exclude))
    .select('startDate endDate status -_id')
    .sort({ startDate: 1 })
    .lean();
  res.json({ intervals });
});
