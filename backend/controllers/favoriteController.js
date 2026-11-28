const Favorite = require('../models/Favorite');
const Vehicle = require('../models/Vehicle');
const { wrap, fail, validId } = require('../lib/http');
exports.addFavorite = wrap(async (req, res) => {
  const { vehicleId } = req.body;
  if (!validId(vehicleId)) throw fail(400, 'Invalid vehicle ID');
  if (!(await Vehicle.exists({ _id: vehicleId }))) throw fail(404, 'Vehicle not found');
  const favorite = await Favorite.findOneAndUpdate(
    { user: req.user.id, vehicle: vehicleId },
    { $setOnInsert: { user: req.user.id, vehicle: vehicleId } },
    { upsert: true, new: true },
  );
  res.status(201).json({ favorite });
});
exports.getFavorites = wrap(async (req, res) => {
  const favorites = await Favorite.find({ user: req.user.id })
    .populate('vehicle')
    .sort({ createdAt: -1 });
  res.json(favorites.filter((f) => f.vehicle));
});
exports.removeFavorite = wrap(async (req, res) => {
  await Favorite.deleteOne({ user: req.user.id, vehicle: req.params.vehicleId });
  res.json({ message: 'Favorite removed' });
});
