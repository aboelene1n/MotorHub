const express = require('express');
const router = express.Router();
const { idParam } = require('../lib/http');
router.param('id', idParam('id'));

const {
  createBooking,
  getMyBookings,
  getReceivedBookings,
  updateBookingStatus,
  cancelBooking,
  getCheckout,
  demoPayment,
  requestReschedule,
  reviewReschedule,
} = require('../controllers/bookingController');

const { protect } = require('../middleware/authMiddleware');

router.use(protect);

router.post('/', createBooking);

router.get('/my-bookings', getMyBookings);

router.get('/received', getReceivedBookings);

router.patch('/:id/status', updateBookingStatus);

router.patch('/:id/cancel', cancelBooking);
router.get('/:id/checkout', getCheckout);
router.post('/:id/demo-payment', demoPayment);
router.post('/:id/reschedule', requestReschedule);
router.patch('/:id/reschedule', reviewReschedule);

module.exports = router;
