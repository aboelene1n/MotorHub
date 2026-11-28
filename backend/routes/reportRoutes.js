const router = require('express').Router();
const { protect } = require('../middleware/authMiddleware');
const { wrap, fail, validId } = require('../lib/http');
const { text } = require('../lib/validation');
const Report = require('../models/Report'),
  Vehicle = require('../models/Vehicle');
router.use(protect);
router.post(
  '/',
  require('../lib/rateLimit')(10),
  wrap(async (req, res) => {
    if (!validId(req.body.vehicleId)) throw fail(400, 'Invalid vehicle.');
    const v = await Vehicle.findById(req.body.vehicleId);
    if (!v) throw fail(404, 'Vehicle not found');
    if (String(v.seller) === req.user.id)
      throw fail(400, 'Use listing management for your own vehicle.');
    if (await Report.exists({ vehicle: v._id, reporter: req.user.id, status: 'Open' }))
      throw fail(409, 'Your report for this listing is already awaiting review.');
    const report = await Report.create({
      vehicle: v._id,
      reporter: req.user.id,
      reason: text(req.body.reason, 'a reason'),
    });
    res.status(201).json({ id: report._id, message: 'Report submitted for review.' });
  }),
);
module.exports = router;
