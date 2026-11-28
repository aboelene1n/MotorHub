const fs = require('fs/promises'),
  path = require('path'),
  Upload = require('../models/Upload'),
  Vehicle = require('../models/Vehicle'),
  { fail } = require('./http');
const directory = () => process.env.UPLOAD_DIR || path.join(__dirname, '../uploads');
const local = (url) => /^\/uploads\/[a-f0-9-]+\.(png|jpg|webp)$/.test(url);
async function attach(images, vehicle, actor, session, previous = []) {
  for (const url of (images || []).filter(local)) {
    const upload = await Upload.findOne({ url }).session(session);
    if (!upload) {
      if (previous.includes(url)) continue;
      throw fail(400, 'Upload this image again before adding it to the listing.');
    }
    if (String(upload.owner) !== actor.id && !previous.includes(url))
      throw fail(403, 'You can only attach your own uploads.');
    await Upload.updateOne({ _id: upload._id }, { $addToSet: { vehicles: vehicle } }, { session });
  }
  const removed = previous.filter((url) => local(url) && !images.includes(url));
  if (removed.length)
    await Upload.updateMany(
      { url: { $in: removed } },
      { $pull: { vehicles: vehicle } },
      { session },
    );
  return removed;
}
async function purge(url, owner) {
  if (!local(url)) return false;
  // The record deletion conflicts with a concurrent attachment transaction.
  if (await Vehicle.exists({ images: url })) return false;
  const filter = { url, vehicles: { $size: 0 }, ...(owner ? { owner } : {}) },
    item = await Upload.findOneAndDelete(filter);
  if (!item) return false;
  try {
    await fs.unlink(path.join(directory(), item.filename));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  return true;
}
async function sweep() {
  const cutoff = new Date(Date.now() - 86400000);
  for (const item of await Upload.find({
    vehicles: { $size: 0 },
    createdAt: { $lt: cutoff },
  }).select('url'))
    await purge(item.url);
}
module.exports = { directory, local, attach, purge, sweep };
