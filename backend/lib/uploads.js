const fs = require('fs/promises'),
  path = require('path'),
  Upload = require('../models/Upload'),
  Vehicle = require('../models/Vehicle'),
  { fail } = require('./http');
const directory = () => process.env.UPLOAD_DIR || path.join(__dirname, '../uploads');
const databaseStorage = () =>
  process.env.UPLOAD_STORAGE === 'mongodb' ||
  (!process.env.UPLOAD_STORAGE && process.env.VERCEL === '1');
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
  if (!databaseStorage()) {
    try {
      await fs.unlink(path.join(directory(), item.filename));
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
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
async function store(filename, content) {
  if (databaseStorage()) {
    const result = await Upload.updateOne({ filename }, { $set: { content } });
    if (!result.matchedCount) throw new Error('Upload record is missing');
  } else {
    await fs.mkdir(directory(), { recursive: true });
    await fs.writeFile(path.join(directory(), filename), content, { flag: 'wx' });
  }
}
function middleware() {
  const disk = require('express').static(directory());
  return async (req, res, next) => {
    if (!databaseStorage()) return disk(req, res, next);
    if (!['GET', 'HEAD'].includes(req.method) || !local('/uploads' + req.path)) return next();
    try {
      const item = await Upload.findOne({ url: '/uploads' + req.path }).select('+content');
      if (!item?.content) return next();
      res.type(item.filename.split('.').pop());
      res.set('Cache-Control', 'public, max-age=86400');
      if (req.method === 'HEAD') return res.end();
      // Streaming avoids buffering the image into the function response payload.
      for (let offset = 0; offset < item.content.length; offset += 65536)
        res.write(item.content.subarray(offset, offset + 65536));
      res.end();
    } catch (error) {
      next(error);
    }
  };
}
module.exports = { directory, local, attach, purge, sweep, store, middleware, databaseStorage };
