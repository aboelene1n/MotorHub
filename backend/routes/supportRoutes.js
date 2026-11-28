const router = require('express').Router();
const { protect, optionalAuth } = require('../middleware/authMiddleware');
const { wrap, fail } = require('../lib/http');
const { text, email } = require('../lib/validation');
const Ticket = require('../models/SupportTicket');
router.post(
  '/',
  optionalAuth,
  require('../lib/rateLimit')(10),
  wrap(async (req, res) => {
    const { topic } = req.body;
    if (!['Account', 'Buying', 'Selling', 'Rentals', 'Other'].includes(topic))
      throw fail(400, 'Choose a help topic.');
    const ticket = await Ticket.create({
      user: req.user?.id,
      name: text(req.body.name, 'your name', 100),
      email: email(req.body.email),
      topic,
      message: text(req.body.message, 'a message', 4000),
    });
    res.status(201).json({
      id: ticket._id,
      message: 'Your message has been received. Keep this reference for follow-up.',
    });
  }),
);
router.get(
  '/mine',
  protect,
  wrap(async (req, res) => {
    res.json(
      await Ticket.find({ user: req.user.id }).select('-email').sort({ createdAt: -1 }).limit(50),
    );
  }),
);
module.exports = router;
