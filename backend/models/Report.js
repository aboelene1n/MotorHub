const m = require('mongoose');
module.exports = m.model(
  'Report',
  new m.Schema(
    {
      vehicle: { type: m.Schema.Types.ObjectId, ref: 'Vehicle', required: true },
      reporter: { type: m.Schema.Types.ObjectId, ref: 'User', required: true },
      reason: { type: String, required: true, maxlength: 2000 },
      status: { type: String, enum: ['Open', 'Resolved', 'Dismissed'], default: 'Open' },
      adminNote: { type: String, maxlength: 2000, default: '' },
      reviewedBy: { type: m.Schema.Types.ObjectId, ref: 'User' },
    },
    { timestamps: true },
  ),
);
