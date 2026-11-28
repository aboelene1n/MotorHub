const mongoose = require('mongoose');
module.exports = mongoose.model(
  'Upload',
  new mongoose.Schema(
    {
      owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
      filename: { type: String, required: true, unique: true },
      url: { type: String, required: true, unique: true },
      bytes: { type: Number, required: true },
      content: { type: Buffer, select: false },
      vehicles: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle' }],
    },
    { timestamps: true },
  ),
);
