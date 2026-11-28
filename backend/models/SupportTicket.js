const m = require('mongoose');
module.exports = m.model(
  'SupportTicket',
  new m.Schema(
    {
      user: { type: m.Schema.Types.ObjectId, ref: 'User' },
      name: { type: String, required: true, maxlength: 100 },
      email: { type: String, required: true, maxlength: 254 },
      topic: {
        type: String,
        enum: ['Account', 'Buying', 'Selling', 'Rentals', 'Other'],
        required: true,
      },
      message: { type: String, required: true, maxlength: 4000 },
      status: { type: String, enum: ['Open', 'Resolved'], default: 'Open' },
      adminNote: { type: String, maxlength: 2000, default: '' },
    },
    { timestamps: true },
  ),
);
