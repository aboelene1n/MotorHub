const router = require('express').Router(),
  fs = require('fs/promises'),
  crypto = require('crypto'),
  path = require('path'),
  mongoose = require('mongoose');
const Upload = require('../models/Upload'),
  User = require('../models/User'),
  { protect } = require('../middleware/authMiddleware'),
  { wrap, fail } = require('../lib/http'),
  files = require('../lib/uploads');
router.use(protect);
router.post(
  '/',
  require('../lib/rateLimit')(20),
  wrap(async (req, res) => {
    const data = req.body.data;
    if (
      typeof data !== 'string' ||
      !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(data)
    )
      throw fail(400, 'Choose a PNG, JPEG or WebP image');
    const bytes = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
    if (bytes.length > 5 * 1024 * 1024 || bytes.length < 12)
      throw fail(400, 'Image must be no larger than 5 MB');
    let ext;
    if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ext = 'png';
    else if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) ext = 'jpg';
    else if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP')
      ext = 'webp';
    else throw fail(400, 'Unsupported image contents');
    const filename = crypto.randomUUID() + '.' + ext,
      url = '/uploads/' + filename,
      session = await mongoose.startSession();
    let record;
    try {
      await session.withTransaction(async () => {
        // Lock the owner so simultaneous uploads cannot bypass the quota.
        await User.updateOne({ _id: req.user.id }, { $inc: { uploadRevision: 1 } }, { session });
        const items = await Upload.find({ owner: req.user.id }).select('bytes').session(session);
        if (
          items.length >= 40 ||
          items.reduce((sum, i) => sum + i.bytes, 0) + bytes.length > 100 * 1024 * 1024
        )
          throw fail(
            409,
            'Your photo storage is full. Remove unused photos before uploading more.',
          );
        [record] = await Upload.create(
          [{ owner: req.user.id, filename, url, bytes: bytes.length }],
          { session },
        );
      });
      await fs.mkdir(files.directory(), { recursive: true });
      await fs.writeFile(path.join(files.directory(), filename), bytes, { flag: 'wx' });
    } catch (e) {
      if (record) await Upload.deleteOne({ _id: record._id });
      throw e;
    } finally {
      await session.endSession();
    }
    res.status(201).json({ url });
  }),
);
router.delete(
  '/:filename',
  wrap(async (req, res) => {
    const url = '/uploads/' + req.params.filename;
    if (!files.local(url)) throw fail(400, 'Invalid upload.');
    const item = await Upload.findOne({ url });
    if (!item || String(item.owner) !== req.user.id) throw fail(404, 'Upload not found');
    if (item.vehicles.length || (await require('../models/Vehicle').exists({ images: url })))
      throw fail(409, 'This photo is still used by a listing.');
    await files.purge(url, req.user.id);
    res.json({ message: 'Unused photo removed.' });
  }),
);
module.exports = router;
