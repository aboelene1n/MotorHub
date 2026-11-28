const router = require('express').Router();
const Inquiry = require('../models/Inquiry'),
  Vehicle = require('../models/Vehicle');
const { protect } = require('../middleware/authMiddleware');
const { wrap, fail, validId, idParam } = require('../lib/http');
const { text, paging } = require('../lib/validation');
const { notify } = require('../lib/notify');
router.use(protect);
router.param('id', idParam('id'));
const participant = (q, id) => [String(q.buyer), String(q.seller)].includes(id);
router.post(
  '/',
  require('../lib/rateLimit')(20),
  wrap(async (req, res) => {
    const { vehicleId, type } = req.body;
    if (!validId(vehicleId) || !['Question', 'TestDrive'].includes(type))
      throw fail(400, 'Choose a vehicle and enquiry type.');
    const message = text(req.body.message, 'a message');
    const v = await Vehicle.findById(vehicleId);
    if (
      !v ||
      v.moderationStatus === 'Hidden' ||
      v.status !== 'Available' ||
      v.listingType !== 'Sale'
    )
      throw fail(404, 'This vehicle is not available for enquiries.');
    if (String(v.seller) === req.user.id) throw fail(400, 'You own this listing.');
    let preferredDate;
    if (type === 'TestDrive') {
      preferredDate = new Date(req.body.preferredDate);
      if (
        typeof req.body.preferredDate !== 'string' ||
        !Number.isFinite(+preferredDate) ||
        preferredDate <= new Date()
      )
        throw fail(400, 'Choose a future test-drive time.');
    }
    const inquiry = await Inquiry.create({
      vehicle: v._id,
      buyer: req.user.id,
      seller: v.seller,
      type,
      preferredDate,
      messages: [{ author: req.user.id, text: message }],
    });
    await notify(
      v.seller,
      type === 'TestDrive' ? 'Test-drive request' : 'New buyer enquiry',
      `A buyer contacted you about ${v.title}.`,
      '/enquiries?view=received',
    );
    res.status(201).json({ inquiry });
  }),
);
router.get(
  '/',
  wrap(async (req, res) => {
    const { page, limit } = paging(req.query);
    const filter = req.query.view === 'received' ? { seller: req.user.id } : { buyer: req.user.id };
    const [items, count] = await Promise.all([
      Inquiry.find(filter)
        .populate('vehicle', 'title images')
        .populate('buyer seller', 'name')
        .sort({ updatedAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Inquiry.countDocuments(filter),
    ]);
    res.json({ items, count, page, totalPages: Math.ceil(count / limit) });
  }),
);
router.get(
  '/:id',
  wrap(async (req, res) => {
    const q = await Inquiry.findById(req.params.id);
    if (!q || !participant(q, req.user.id)) throw fail(404, 'Enquiry not found');
    await q.populate([
      { path: 'vehicle', select: 'title images' },
      { path: 'buyer seller messages.author', select: 'name' },
    ]);
    res.json(q);
  }),
);
router.post(
  '/:id/messages',
  require('../lib/rateLimit')(60),
  wrap(async (req, res) => {
    const message = text(req.body.message, 'a message');
    const q = await Inquiry.findById(req.params.id);
    if (!q || !participant(q, req.user.id)) throw fail(404, 'Enquiry not found');
    const updated = await Inquiry.findOneAndUpdate(
      { _id: q._id, status: { $in: ['Open', 'Accepted'] }, 'messages.99': { $exists: false } },
      { $push: { messages: { author: req.user.id, text: message, sentAt: new Date() } } },
      { new: true },
    );
    if (!updated) throw fail(409, 'This conversation is closed or has reached 100 messages.');
    const other = String(q.buyer) === req.user.id ? q.seller : q.buyer;
    await notify(
      other,
      'New enquiry reply',
      'There is a new reply in your vehicle enquiry.',
      '/enquiries/' + q._id,
    );
    res.json(updated);
  }),
);
router.patch(
  '/:id/status',
  wrap(async (req, res) => {
    const q = await Inquiry.findById(req.params.id);
    if (!q || !participant(q, req.user.id)) throw fail(404, 'Enquiry not found');
    const status = req.body.status,
      seller = String(q.seller) === req.user.id;
    if (
      !['Accepted', 'Declined', 'Closed'].includes(status) ||
      (status !== 'Closed' && (!seller || q.type !== 'TestDrive'))
    )
      throw fail(403, 'You cannot make this change.');
    if (status === 'Accepted' && q.preferredDate <= new Date())
      throw fail(409, 'This requested test-drive time has passed.');
    const updated = await Inquiry.findOneAndUpdate(
      { _id: q._id, status: { $in: ['Open', 'Accepted'] } },
      { $set: { status } },
      { new: true },
    );
    if (!updated) throw fail(409, 'This enquiry is already closed.');
    await notify(
      String(q.buyer) === req.user.id ? q.seller : q.buyer,
      'Enquiry ' + status.toLowerCase(),
      'Your vehicle enquiry was ' + status.toLowerCase() + '.',
      '/enquiries/' + q._id,
    );
    res.json(updated);
  }),
);
module.exports = router;
