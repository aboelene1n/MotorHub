const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema(
  {
    dailyRate: { type: Number, min: 0 },
    expiresAt: Date,
    paymentHistory: { type: [mongoose.Schema.Types.Mixed], default: [] },
    changeRequest: {
      startDate: Date,
      endDate: Date,
      totalDays: Number,
      totalPrice: Number,
      status: { type: String, enum: ['Pending', 'Approved', 'Rejected', 'Expired', 'Cancelled'] },
      requestedAt: Date,
      expiresAt: Date,
    },
    payment: {
      status: { type: String, enum: ['Unpaid', 'Paid', 'Refunded'], default: 'Unpaid' },
      mode: { type: String, enum: ['Demo'], default: 'Demo' },
      amount: { type: Number, min: 0, default: 0 },
      currency: { type: String, default: 'EGP' },
      reference: { type: String, default: '' },
      paidAt: Date,
      refundedAt: Date,
    },
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vehicle',
      required: true,
    },

    renter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    startDate: {
      type: Date,
      required: true,
    },

    endDate: {
      type: Date,
      required: true,
    },

    totalDays: {
      type: Number,
      required: true,
    },

    totalPrice: {
      type: Number,
      required: true,
    },

    status: {
      type: String,
      enum: ['Pending', 'Confirmed', 'Rejected', 'Cancelled', 'Completed', 'Expired'],
      default: 'Pending',
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model('Booking', bookingSchema);
