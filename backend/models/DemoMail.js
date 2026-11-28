const mongoose = require('mongoose');
module.exports = mongoose.model(
  'DemoMail',
  new mongoose.Schema({
    id: { type: String, unique: true, required: true },
    to: { type: String, required: true },
    subject: String,
    text: String,
    resetUrl: String,
    createdAt: { type: Date, default: Date.now, expires: 86400 },
  }),
);
