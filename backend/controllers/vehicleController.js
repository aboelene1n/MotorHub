const Vehicle = require('../models/Vehicle');
const Booking = require('../models/Booking');
const Favorite = require('../models/Favorite');
const lock = require('../lib/vehicleLock');
const { wrap, fail } = require('../lib/http');
const { input, enums } = require('../lib/vehicleInput');
const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
exports.getVehicles = wrap(async (req, res) => {
  const q = req.query,
    filter = { status: 'Available', moderationStatus: { $ne: 'Hidden' } };
  for (const [key, value] of Object.entries(q))
    if (typeof value !== 'string' || value.length > 200) throw fail(400, 'Invalid ' + key);
  for (const key of ['listingType', 'transmission', 'fuelType'])
    if (q[key]) {
      if (!enums[key].includes(q[key])) throw fail(400, 'Invalid ' + key);
      filter[key] = q[key];
    }
  for (const key of ['brand', 'model', 'bodyType'])
    if (q[key]) filter[key] = { $regex: '^' + literal(q[key]) + '$', $options: 'i' };
  for (const [key, op] of [
    ['minYear', '$gte'],
    ['maxYear', '$lte'],
  ]) {
    if (q[key] !== undefined && q[key] !== '') {
      const year = Number(q[key]);
      if (!Number.isInteger(year) || year < 1980 || year > 2027) throw fail(400, 'Invalid ' + key);
      filter.year = { ...filter.year, [op]: year };
    }
  }
  if (filter.year?.$gte > filter.year?.$lte) throw fail(400, 'Minimum year exceeds maximum');
  if (q.search)
    filter.$or = ['title', 'brand', 'model'].map((key) => ({
      [key]: { $regex: literal(q.search), $options: 'i' },
    }));
  if (q.location) {
    const governorate = require('../lib/locations').normalize(q.location);
    if (!governorate) throw fail(400, 'Choose a valid governorate.');
    filter.$and = [require('../lib/locations').locationFilter(governorate)];
  }
  for (const [key, op] of [
    ['minPrice', '$gte'],
    ['maxPrice', '$lte'],
  ])
    if (q[key] !== undefined && q[key] !== '') {
      const n = Number(q[key]);
      if (!Number.isFinite(n) || n < 0) throw fail(400, 'Invalid ' + key);
      filter.price = { ...filter.price, [op]: n };
    }
  if (filter.price?.$gte > filter.price?.$lte) throw fail(400, 'Minimum price exceeds maximum');
  const sorts = {
    newest: { createdAt: -1, _id: -1 },
    oldest: { createdAt: 1, _id: 1 },
    price_asc: { price: 1, _id: 1 },
    price_desc: { price: -1, _id: 1 },
    year_desc: { year: -1, _id: 1 },
    mileage_asc: { mileage: 1, _id: 1 },
  };
  const sort = q.sort || 'newest';
  if (!sorts[sort]) throw fail(400, 'Choose a valid sort order.');
  const { page, limit } = require('../lib/validation').paging(q, 12, 48);
  const [count, vehicles] = await Promise.all([
    Vehicle.countDocuments(filter),
    Vehicle.find(filter)
      .populate('seller', 'name')
      .sort(sorts[sort])
      .skip((page - 1) * limit)
      .limit(limit),
  ]);
  res.json({ count, vehicles, page, limit, totalPages: Math.ceil(count / limit) });
});
exports.getVehicleById = wrap(async (req, res) => {
  const v = await Vehicle.findById(req.params.id).populate(
    'seller',
    req.user ? 'name email phone' : 'name',
  );
  if (!v) throw fail(404, 'Vehicle not found');
  if (
    v.moderationStatus === 'Hidden' &&
    req.user?.role !== 'admin' &&
    String(v.seller?._id) !== req.user?.id
  ) {
    if (
      !req.user ||
      !(await Booking.exists({
        vehicle: v._id,
        $or: [{ renter: req.user.id }, { owner: req.user.id }],
      }))
    )
      throw fail(404, 'Vehicle not found');
  }
  res.json(v);
});

exports.createVehicle = wrap(async (req, res) => {
  const fields = input(req.body);
  delete fields.status;
  const session = await require('mongoose').startSession();
  let vehicle;
  try {
    await session.withTransaction(async () => {
      await require('../lib/activeAccount')(req.user.id, session);
      [vehicle] = await Vehicle.create([{ ...fields, seller: req.user.id }], { session });
      await require('../lib/uploads').attach(vehicle.images, vehicle._id, req.user, session);
    });
  } finally {
    await session.endSession();
  }
  res.status(201).json({ vehicle });
});
const own = (v, u) => {
  if (String(v.seller) !== u.id && u.role !== 'admin')
    throw fail(403, 'You cannot manage this listing');
};
const active = (id) => ({ vehicle: id, ...require('../lib/bookingRules').active() });
exports.updateVehicle = wrap(async (req, res) => {
  const fields = input(req.body);
  let removed = [];
  const vehicle = await lock(req.params.id, async (v, session) => {
    own(v, req.user);
    if (await Booking.exists(active(v._id)).session(session))
      throw fail(409, 'Resolve active rental bookings before editing this listing');
    if (fields.images)
      removed = await require('../lib/uploads').attach(
        fields.images,
        v._id,
        req.user,
        session,
        v.images,
      );
    Object.assign(v, fields);
    await v.save({ session });
    return v;
  });
  for (const url of removed) await require('../lib/uploads').purge(url);
  res.json({ vehicle });
});
exports.deleteVehicle = wrap(async (req, res) => {
  let removed = [];
  await lock(req.params.id, async (v, session) => {
    own(v, req.user);
    if (await Booking.exists(active(v._id)).session(session))
      throw fail(409, 'Resolve active rental bookings before deleting this listing');
    removed = await require('../lib/uploads').attach([], v._id, req.user, session, v.images);
    await Favorite.deleteMany({ vehicle: v._id }, { session });
    await v.deleteOne({ session });
  });
  for (const url of removed) await require('../lib/uploads').purge(url);
  res.json({ message: 'Listing deleted' });
});
exports.getMyVehicles = wrap(async (req, res) =>
  res.json(await Vehicle.find({ seller: req.user.id }).sort({ createdAt: -1 })),
);
