const User = require('../models/User');
const { fail } = require('./http');
// Serialize account removal with new listings and rental requests.
module.exports = async (id, session) => {
  const user = await User.findOneAndUpdate(
    { _id: id, isSuspended: { $ne: true }, archivedAt: null },
    { $inc: { accountRevision: 1 } },
    { new: true, session },
  );
  if (!user) throw fail(403, 'This account is unavailable. Contact support.');
};
