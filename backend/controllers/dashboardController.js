const Vehicle = require('../models/Vehicle');
const Booking = require('../models/Booking');
const Favorite = require('../models/Favorite');

exports.getDashboard = async (req, res) => {
  try {
    await require('../lib/bookingLifecycle').sweep();
    const userId = req.user.id;

    const [
      totalListings,
      availableListings,
      totalFavorites,
      bookingsMade,
      bookingsReceived,
      recentListings,
      recentBookings,
      pendingRequests,
      nextRental,
    ] = await Promise.all([
      Vehicle.countDocuments({ seller: userId }),
      Vehicle.countDocuments({
        seller: userId,
        status: 'Available',
      }),
      Favorite.countDocuments({ user: userId }),
      Booking.countDocuments({ renter: userId }),
      Booking.countDocuments({ owner: userId }),
      Vehicle.find({ seller: userId }).sort({ createdAt: -1 }).limit(5),
      Booking.find({
        $or: [{ renter: userId }, { owner: userId }],
      })
        .populate('vehicle', 'title brand model price images')
        .sort({ createdAt: -1 })
        .limit(5),
      Booking.countDocuments({ owner: userId, status: 'Pending', startDate: { $gt: new Date() } }),
      Booking.findOne({ renter: userId, status: 'Confirmed', endDate: { $gt: new Date() } })
        .populate('vehicle', 'title images')
        .sort({ startDate: 1 }),
    ]);

    res.json({
      statistics: {
        totalListings,
        availableListings,
        totalFavorites,
        bookingsMade,
        bookingsReceived,
        pendingRequests,
      },
      recentListings,
      recentBookings,
      nextRental,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
