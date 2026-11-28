const jwt = require('jsonwebtoken');
const cookieName = 'motorhub_session';
const options = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/api',
  maxAge: 7 * 86400000,
});
function issue(res, user) {
  const token = jwt.sign(
    { id: String(user._id), version: user.tokenVersion || 0 },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '7d' },
  );
  res.cookie(cookieName, token, options());
  return token;
}
function clear(res) {
  const { maxAge: _maxAge, ...opts } = options();
  res.clearCookie(cookieName, opts);
}
const read = (req) =>
  req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7)
    : req.cookies?.[cookieName];
module.exports = { issue, clear, read, cookieName };
