const User = require('../models/User');
const bcrypt = require('bcryptjs');
const { wrap, fail } = require('../lib/http');
const publicUser = (u) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  phone: u.phone,
  role: u.role,
});
const token = (res, user) => require('../lib/session').issue(res, user);
const credentials = (body, minimum = 8) => {
  if (typeof body.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()))
    throw fail(400, 'Enter a valid email');
  if (typeof body.password !== 'string' || body.password.length < minimum)
    throw fail(400, `Password must be at least ${minimum} characters.`);
  if (Buffer.byteLength(body.password) > 72)
    throw fail(400, 'Password is too long. Please choose a shorter password.');
  return { email: body.email.trim().toLowerCase(), password: body.password };
};

exports.register = wrap(async (req, res) => {
  const { email, password } = credentials(req.body),
    { name } = req.body,
    phone = require('../lib/phone')(req.body.phone === undefined ? '' : req.body.phone);
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 100)
    throw fail(400, 'Enter a name up to 100 characters.');
  // Always hash and return the same acknowledgement, including duplicate emails.
  const hash = await bcrypt.hash(password, 12);
  try {
    await User.create({ name: name.trim(), email, password: hash, phone });
  } catch (e) {
    if (e.code !== 11000) throw e;
  }
  res.status(202).json({
    message:
      'If this email can be used, your account is ready. Continue to sign in, or reset your password if you already have an account.',
  });
});
exports.login = wrap(async (req, res) => {
  const { email, password } = credentials(req.body, 1);
  const user = await User.findOne({ email });
  if (!user || !(await bcrypt.compare(password, user.password)))
    throw fail(401, 'Invalid email or password');
  if (user.isSuspended) throw fail(403, 'Your account is suspended. Contact support for help.');
  res.json({ token: token(res, user), user: publicUser(user) });
});
exports.getProfile = wrap(async (req, res) =>
  res.json(publicUser(await User.findById(req.user.id))),
);

exports.updateProfile = wrap(async (req, res) => {
  const { name, phone = '' } = req.body;
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 100)
    throw fail(400, 'Enter a name of up to 100 characters.');
  const normalized = require('../lib/phone')(phone);
  const user = await User.findByIdAndUpdate(
    req.user.id,
    { $set: { name: name.trim(), phone: normalized } },
    { new: true, runValidators: true },
  );
  if (!user) throw fail(404, 'Account not found');
  res.json({ user: publicUser(user) });
});
exports.changePassword = wrap(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (typeof currentPassword !== 'string' || Buffer.byteLength(currentPassword) > 72)
    throw fail(400, 'Enter your current password.');
  const user = await User.findById(req.user.id);
  if (!user) throw fail(404, 'Account not found');
  credentials({ email: user.email, password: newPassword });
  if (!(await bcrypt.compare(currentPassword, user.password)))
    throw fail(400, 'Your current password is incorrect.');
  if (currentPassword === newPassword)
    throw fail(400, 'Choose a password different from your current one.');
  const updated = await User.findOneAndUpdate(
    { _id: user._id, password: user.password },
    {
      $set: { password: await bcrypt.hash(newPassword, 12) },
      $inc: { tokenVersion: 1 },
      $unset: { resetTokenHash: 1, resetTokenExpires: 1, resetIssuedAt: 1 },
    },
    { new: true },
  );
  if (!updated) throw fail(409, 'Your password was already changed. Please sign in again.');
  res.json({ user: publicUser(updated), token: token(res, updated) });
});

exports.recoveryOptions = (req, res) =>
  res.json({ deliveryMode: require('../lib/mailer').mode() === 'demo' ? 'demo' : 'email' });
exports.forgotPassword = wrap(async (req, res) => {
  const email = require('../lib/validation').email(req.body.email),
    crypto = require('crypto'),
    mailer = require('../lib/mailer');
  const raw = crypto.randomBytes(32).toString('hex'),
    now = new Date();
  const user = await User.findOneAndUpdate(
    {
      email,
      isSuspended: { $ne: true },
      $or: [
        { resetIssuedAt: { $lt: new Date(Date.now() - 60000) } },
        { resetIssuedAt: { $exists: false } },
      ],
    },
    {
      $set: {
        resetTokenHash: crypto.createHash('sha256').update(raw).digest('hex'),
        resetTokenExpires: new Date(Date.now() + 1800000),
        resetIssuedAt: now,
      },
    },
    { new: true },
  );
  if (user) {
    const base = (process.env.APP_URL || process.env.CLIENT_URL || 'http://localhost:5173')
      .split(',')[0]
      .replace(/\/$/, '');
    try {
      await mailer.sendReset(email, base + '/reset-password?token=' + raw);
    } catch (e) {
      console.error('Password reset delivery failed:', e.name);
    }
  }
  res.status(202).json({
    message: 'If an account matches that email, password reset instructions have been sent.',
  });
});
exports.resetPassword = wrap(async (req, res) => {
  const { token: raw, newPassword } = req.body;
  if (typeof raw !== 'string' || !/^[a-f0-9]{64}$/.test(raw))
    throw fail(400, 'This reset link is invalid or has expired.');
  credentials({ email: 'validation@example.com', password: newPassword });
  const hash = require('crypto').createHash('sha256').update(raw).digest('hex');
  const user = await User.findOneAndUpdate(
    { resetTokenHash: hash, resetTokenExpires: { $gt: new Date() }, isSuspended: { $ne: true } },
    {
      $set: { password: await bcrypt.hash(newPassword, 12) },
      $unset: { resetTokenHash: 1, resetTokenExpires: 1, resetIssuedAt: 1 },
      $inc: { tokenVersion: 1 },
    },
    { new: true },
  );
  if (!user) throw fail(400, 'This reset link is invalid or has expired.');
  await require('../lib/notify').notify(
    user._id,
    'Password reset',
    'Your password was reset and older sessions have been signed out.',
    '/account',
  );
  res.json({ message: 'Password reset. Sign in with your new password.' });
});

exports.logout = (req, res) => {
  require('../lib/session').clear(res);
  res.json({ message: 'Signed out.' });
};
