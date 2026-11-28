const express = require('express');
const router = express.Router();
const { idParam } = require('../lib/http');
router.param('id', idParam('id'));

const {
  getVehicles,
  getVehicleById,
  createVehicle,
  updateVehicle,
  deleteVehicle,
  getMyVehicles,
} = require('../controllers/vehicleController');

const { protect, optionalAuth } = require('../middleware/authMiddleware');

// Public routes
router.get('/', optionalAuth, getVehicles);

// Protected routes
router.get('/my-listings', protect, getMyVehicles);

// Vehicle ID routes
router.get(
  '/:id/availability',
  optionalAuth,
  require('../controllers/bookingController').availability,
);
router.get('/:id', optionalAuth, getVehicleById);
router.post('/', protect, createVehicle);
router.put('/:id', protect, updateVehicle);
router.delete('/:id', protect, deleteVehicle);

module.exports = router;
