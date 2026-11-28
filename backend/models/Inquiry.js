const m = require('mongoose');
const schema = new m.Schema(
  {
    vehicle: { type: m.Schema.Types.ObjectId, ref: 'Vehicle', required: true },
    buyer: { type: m.Schema.Types.ObjectId, ref: 'User', required: true },
    seller: { type: m.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['Question', 'TestDrive'], required: true },
    preferredDate: Date,
    status: { type: String, enum: ['Open', 'Accepted', 'Declined', 'Closed'], default: 'Open' },
    messages: [
      {
        author: { type: m.Schema.Types.ObjectId, ref: 'User', required: true },
        text: { type: String, required: true, maxlength: 2000 },
        sentAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true },
);
schema.index({ buyer: 1, updatedAt: -1 });
schema.index({ seller: 1, updatedAt: -1 });
module.exports = m.model('Inquiry', schema);
