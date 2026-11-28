const router = require('express').Router();
const { protect } = require('../middleware/authMiddleware');
const { wrap, idParam, fail } = require('../lib/http');
const { paging } = require('../lib/validation');
const Notification = require('../models/Notification');
router.use(protect);
router.param('id', idParam('id'));
router.get(
  '/',
  wrap(async (req, res) => {
    const { page, limit } = paging(req.query, 20, 50);
    const filter = { user: req.user.id };
    const [items, count, unread] = await Promise.all([
      Notification.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Notification.countDocuments(filter),
      Notification.countDocuments({ ...filter, readAt: null }),
    ]);
    res.json({ items, count, unread, page, totalPages: Math.ceil(count / limit) });
  }),
);
router.patch(
  '/read-all',
  wrap(async (req, res) => {
    await Notification.updateMany(
      { user: req.user.id, readAt: null },
      { $set: { readAt: new Date() } },
    );
    res.json({ message: 'All notifications marked as read.' });
  }),
);
router.patch(
  '/:id/read',
  wrap(async (req, res) => {
    const n = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user.id },
      { $set: { readAt: new Date() } },
      { new: true },
    );
    if (!n) throw fail(404, 'Notification not found');
    res.json(n);
  }),
);
module.exports = router;
