const literal = require('../lib/literal');
const router = require('express').Router();
const { protect, requireAdmin } = require('../middleware/authMiddleware');
const { wrap, fail, idParam } = require('../lib/http');
const { text, paging } = require('../lib/validation');
const { notify } = require('../lib/notify');
const User = require('../models/User'),
  Vehicle = require('../models/Vehicle'),
  Report = require('../models/Report'),
  Ticket = require('../models/SupportTicket'),
  Booking = require('../models/Booking');
router.use(protect, requireAdmin);
router.param('id', idParam('id'));

// Platform-wide reads stay behind the same administrator guard as moderation.
function queryFilter(req, kind) {
  const q = req.query.q || '',
    status = req.query.status || '';
  if (typeof q !== 'string' || q.length > 200 || typeof status !== 'string')
    throw fail(400, 'Invalid administration filter.');
  const filter = {};
  const fields = {
    users: ['name', 'email'],
    vehicles: ['title', 'brand', 'model'],
    reports: ['reason'],
    support: ['name', 'email', 'message'],
  }[kind];
  if (q && fields) {
    const escaped = literal(q.trim());
    filter.$or = fields.map((key) => ({ [key]: { $regex: escaped, $options: 'i' } }));
  }
  if (status) {
    if (kind === 'users') {
      if (!['Active', 'Suspended'].includes(status)) throw fail(400, 'Invalid account status.');
      filter.isSuspended = status === 'Suspended' ? true : { $ne: true };
    } else if (kind === 'vehicles') {
      if (!['Published', 'Hidden'].includes(status)) throw fail(400, 'Invalid listing visibility.');
      filter.moderationStatus = status === 'Hidden' ? 'Hidden' : { $ne: 'Hidden' };
    } else {
      const values =
        kind === 'reports'
          ? ['Open', 'Resolved', 'Dismissed']
          : kind === 'support'
            ? ['Open', 'Resolved']
            : ['Pending', 'Confirmed', 'Completed', 'Cancelled', 'Rejected', 'Expired'];
      if (!values.includes(status)) throw fail(400, 'Invalid record status.');
      filter.status = status;
    }
  }
  return filter;
}
router.get(
  '/summary',
  wrap(async (req, res) => {
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setUTCHours(0, 0, 0, 0);
      d.setUTCDate(d.getUTCDate() - 6 + i);
      return d;
    });
    const daily = (Model) =>
      Model.aggregate([
        { $match: { createdAt: { $gte: days[0] } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } },
            count: { $sum: 1 },
          },
        },
      ]);
    const [
      users,
      listings,
      hidden,
      openReports,
      openTickets,
      suspended,
      bookings,
      pendingBookings,
      confirmedBookings,
      saleListings,
      rentalListings,
      availableListings,
      latestListings,
      latestUsers,
      reports,
      tickets,
      userDays,
      listingDays,
      bookingDays,
    ] = await Promise.all([
      User.countDocuments({}),
      Vehicle.countDocuments({}),
      Vehicle.countDocuments({ moderationStatus: 'Hidden' }),
      Report.countDocuments({ status: 'Open' }),
      Ticket.countDocuments({ status: 'Open' }),
      User.countDocuments({ isSuspended: true }),
      Booking.countDocuments({}),
      Booking.countDocuments({ status: 'Pending', ...require('../lib/bookingRules').active() }),
      Booking.countDocuments({ status: 'Confirmed', endDate: { $gt: new Date() } }),
      Vehicle.countDocuments({ listingType: 'Sale' }),
      Vehicle.countDocuments({ listingType: 'Rent' }),
      Vehicle.countDocuments({ status: 'Available', moderationStatus: { $ne: 'Hidden' } }),
      Vehicle.find({})
        .select('title images listingType moderationStatus seller createdAt')
        .populate('seller', 'name')
        .sort({ createdAt: -1, _id: -1 })
        .limit(4)
        .lean(),
      User.find({}).select('name email createdAt').sort({ createdAt: -1, _id: -1 }).limit(4).lean(),
      Report.find({ status: 'Open' })
        .select('reason createdAt')
        .sort({ createdAt: 1 })
        .limit(4)
        .lean(),
      Ticket.find({ status: 'Open' })
        .select('topic createdAt')
        .sort({ createdAt: 1 })
        .limit(4)
        .lean(),
      daily(User),
      daily(Vehicle),
      daily(Booking),
    ]);
    const timeline = days.map((d) => {
      const date = d.toISOString().slice(0, 10);
      return {
        date,
        users: userDays.find((x) => x._id === date)?.count || 0,
        listings: listingDays.find((x) => x._id === date)?.count || 0,
        bookings: bookingDays.find((x) => x._id === date)?.count || 0,
      };
    });
    const queue = [
      ...reports.map((x) => ({
        id: x._id,
        type: 'reports',
        title: x.reason,
        createdAt: x.createdAt,
      })),
      ...tickets.map((x) => ({
        id: x._id,
        type: 'support',
        title: x.topic + ' support request',
        createdAt: x.createdAt,
      })),
    ]
      .sort((a, b) => a.createdAt - b.createdAt)
      .slice(0, 4);
    res.json({
      users,
      listings,
      hidden,
      published: listings - hidden,
      openReports,
      openTickets,
      suspended,
      bookings,
      pendingBookings,
      confirmedBookings,
      saleListings,
      rentalListings,
      availableListings,
      latestListings,
      latestUsers,
      timeline,
      queue,
    });
  }),
);
router.get(
  '/bookings',
  wrap(async (req, res) => {
    await require('../lib/bookingLifecycle').sweep();
    const { page, limit } = paging(req.query),
      filter = queryFilter(req, 'bookings');
    if (req.query.q) {
      const q = literal(req.query.q.trim());
      const [vehicles, users] = await Promise.all([
        Vehicle.find({ title: { $regex: q, $options: 'i' } }).select('_id'),
        User.find({
          $or: [{ name: { $regex: q, $options: 'i' } }, { email: { $regex: q, $options: 'i' } }],
        }).select('_id'),
      ]);
      filter.$or = [
        { vehicle: { $in: vehicles.map((v) => v._id) } },
        { owner: { $in: users.map((u) => u._id) } },
        { renter: { $in: users.map((u) => u._id) } },
      ];
    }
    const [items, count] = await Promise.all([
      Booking.find(filter)
        .populate('vehicle', 'title')
        .populate('owner renter', 'name email')
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Booking.countDocuments(filter),
    ]);
    res.json({ items, count, page, totalPages: Math.ceil(count / limit) });
  }),
);
router.get(
  '/users',
  wrap(async (req, res) => {
    const { page, limit } = paging(req.query),
      filter = queryFilter(req, 'users');
    const [items, count] = await Promise.all([
      User.find(filter)
        .select('name email role isSuspended createdAt')
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      User.countDocuments(filter),
    ]);
    res.json({ items, count, page, totalPages: Math.ceil(count / limit) });
  }),
);
router.patch(
  '/users/:id',
  wrap(async (req, res) => {
    if (typeof req.body.isSuspended !== 'boolean') throw fail(400, 'Choose an account status.');
    const u = await User.findById(req.params.id);
    if (!u) throw fail(404, 'Account not found');
    if (u.role === 'admin' || req.user.id === String(u._id))
      throw fail(403, 'Administrator accounts cannot be suspended here.');
    const user = await User.findByIdAndUpdate(
      u._id,
      {
        $set: { isSuspended: req.body.isSuspended },
        $inc: { tokenVersion: 1 },
        $unset: { resetTokenHash: 1, resetTokenExpires: 1, resetIssuedAt: 1 },
      },
      { new: true },
    ).select('name email role isSuspended');
    res.json({ user });
  }),
);
router.get(
  '/vehicles',
  wrap(async (req, res) => {
    const { page, limit } = paging(req.query),
      filter = queryFilter(req, 'vehicles');
    const [items, count] = await Promise.all([
      Vehicle.find(filter)
        .populate('seller', 'name email')
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Vehicle.countDocuments(filter),
    ]);
    res.json({ items, count, page, totalPages: Math.ceil(count / limit) });
  }),
);
router.patch(
  '/vehicles/:id',
  wrap(async (req, res) => {
    const { moderationStatus } = req.body;
    if (!['Published', 'Hidden'].includes(moderationStatus))
      throw fail(400, 'Choose a visibility status.');
    const reason =
      moderationStatus === 'Hidden'
        ? text(req.body.reason, 'a reason for hiding this listing')
        : '';
    const vehicle = await require('../lib/vehicleLock')(req.params.id, async (v, session) => {
      v.moderationStatus = moderationStatus;
      v.moderationReason = reason;
      await v.save({ session });
      await notify(
        v.seller,
        'Listing ' + (moderationStatus === 'Hidden' ? 'hidden' : 'published'),
        moderationStatus === 'Hidden'
          ? `Your listing ${v.title} was hidden: ${reason}`
          : `Your listing ${v.title} is visible again.`,
        '/my-listings',
        session,
      );
      return v;
    });
    res.json({ vehicle });
  }),
);
router.get(
  '/reports',
  wrap(async (req, res) => {
    const { page, limit } = paging(req.query),
      filter = queryFilter(req, 'reports');
    const [items, count] = await Promise.all([
      Report.find(filter)
        .populate('vehicle', 'title moderationStatus')
        .populate('reporter', 'name')
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Report.countDocuments(filter),
    ]);
    res.json({ items, count, page, totalPages: Math.ceil(count / limit) });
  }),
);
router.patch(
  '/reports/:id',
  wrap(async (req, res) => {
    if (!['Resolved', 'Dismissed'].includes(req.body.status))
      throw fail(400, 'Choose a report decision.');
    const note = text(req.body.note, 'a review note');
    const report = await Report.findOneAndUpdate(
      { _id: req.params.id, status: 'Open' },
      { $set: { status: req.body.status, adminNote: note, reviewedBy: req.user.id } },
      { new: true },
    );
    if (!report) throw fail(409, 'This report was already reviewed.');
    await notify(
      report.reporter,
      'Report reviewed',
      'Your listing report has been ' + report.status.toLowerCase() + '.',
      '/cars',
    );
    res.json(report);
  }),
);
router.get(
  '/support',
  wrap(async (req, res) => {
    const { page, limit } = paging(req.query),
      filter = queryFilter(req, 'support');
    const [items, count] = await Promise.all([
      Ticket.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Ticket.countDocuments(filter),
    ]);
    res.json({ items, count, page, totalPages: Math.ceil(count / limit) });
  }),
);
router.patch(
  '/support/:id',
  wrap(async (req, res) => {
    const note = text(req.body.note, 'a reply');
    const ticket = await Ticket.findOneAndUpdate(
      { _id: req.params.id, status: 'Open' },
      { $set: { status: 'Resolved', adminNote: note } },
      { new: true },
    );
    if (!ticket) throw fail(409, 'This message was already resolved.');
    if (ticket.user)
      await notify(
        ticket.user,
        'Support replied',
        'There is a reply to your support request.',
        '/contact',
      );
    res.json(ticket);
  }),
);
router.get(
  '/mailbox',
  wrap(async (req, res) => {
    if (require('../lib/mailer').mode() !== 'demo') throw fail(404, 'Demo inbox is not enabled.');
    res.json({ items: await require('../lib/mailer').inbox() });
  }),
);
module.exports = router;
