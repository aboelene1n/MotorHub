const m = require('mongoose');
const schema = new m.Schema(
  {
    user: { type: m.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, maxlength: 160 },
    message: { type: String, required: true, maxlength: 1000 },
    href: { type: String, required: true },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
);
schema.index({ user: 1, createdAt: -1 });
module.exports = m.model('Notification', schema);
