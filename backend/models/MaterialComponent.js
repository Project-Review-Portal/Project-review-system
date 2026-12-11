const mongoose = require('mongoose');

const MaterialComponentSchema = new mongoose.Schema({
  panel: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Panel',
    required: false,
    default: null,
  },
  programme: {
    type: String,
    required: true,
  },
  name: {
    type: String,
    required: true,
    trim: true,
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  session: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Session',
    index: true,
  }
}, { timestamps: true });

MaterialComponentSchema.index({ createdBy: 1, programme: 1, session: 1 });

module.exports = mongoose.model('MaterialComponent', MaterialComponentSchema);
