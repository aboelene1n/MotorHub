const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { wrap, fail, validId } = require('../lib/http');
const protect = wrap(async (req, res, next) => {
  const sessionToken = require('../lib/session').read(req);
  if (!sessionToken) throw fail(401, 'Please sign in');
  let decoded;
  try {
    decoded = jwt.verify(sessionToken, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    throw fail(401, 'Session expired. Please sign in again');
  }
  if (!validId(decoded.id)) throw fail(401, 'Invalid session');
  const user = await User.findById(decoded.id).select('-password');
  if (!user) throw fail(401, 'Account no longer exists');
  if (user.isSuspended) throw fail(403, 'Your account is suspended. Contact support for help.');
  if ((decoded.version || 0) !== (user.tokenVersion || 0))
    throw fail(401, 'Your password changed. Please sign in again');
  req.user = { id: String(user._id), role: user.role };
  next();
});

const optionalAuth = wrap(async (req, res, next) => {
  const sessionToken = require('../lib/session').read(req);
  if (sessionToken) {
    try {
      const decoded = jwt.verify(sessionToken, process.env.JWT_SECRET, { algorithms: ['HS256'] });
      if (validId(decoded.id)) {
        const u = await User.findById(decoded.id).select('role tokenVersion isSuspended');
        if (u && !u.isSuspended && (decoded.version || 0) === (u.tokenVersion || 0))
          req.user = { id: String(u._id), role: u.role };
      }
    } catch {
      /* Anonymous browsing remains available when a session expires. */
    }
  }
  next();
});
const requireAdmin = (req, res, next) =>
  req.user?.role === 'admin' ? next() : next(fail(403, 'Administrator access required.'));
module.exports = { protect, optionalAuth, requireAdmin };
