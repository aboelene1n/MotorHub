const express = require('express');
const router = express.Router();

const {
  register,
  login,
  getProfile,
  updateProfile,
  changePassword,
  forgotPassword,
  resetPassword,
  recoveryOptions,
  logout,
} = require('../controllers/authController');

const { protect } = require('../middleware/authMiddleware');

router.get('/recovery-options', recoveryOptions);
const rateLimit = require('../lib/rateLimit');
const accountKey = (req) =>
  req.ip +
  ':' +
  String(req.body.email || '')
    .trim()
    .toLowerCase()
    .slice(0, 254);
router.post('/forgot-password', rateLimit(8, 900000, { key: accountKey }), forgotPassword);
router.post('/reset-password', rateLimit(25), resetPassword);
router.post('/logout', logout);
router.post('/register', rateLimit(10, 900000, { key: accountKey }), register);
router.post(
  '/login',
  rateLimit(15, 900000, { key: accountKey, skipSuccessfulRequests: true }),
  login,
);
router.get('/profile', protect, getProfile);
router.patch('/profile', protect, updateProfile);
router.patch('/password', protect, changePassword);

module.exports = router;
