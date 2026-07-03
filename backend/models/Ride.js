const mongoose = require('mongoose');

const rideSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  driver: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver',
    default: null,
  },
  pickup: {
    type: String,
    required: true,
  },
  destination: {
    type: String,
    required: true,
  },
  vehicle: {
    type: String,
    default: 'Economy',
  },
  fare: {
    type: String,
    default: '',
  },
  distance: {
    type: String,
    default: '',
  },
  payment: {
    type: String,
    default: 'cash',
  },
  status: {
    type: String,
    enum: ['pending', 'searching', 'accepted', 'in-transit', 'completed'],
    default: 'pending',
  }
}, { timestamps: true });

module.exports = mongoose.model('Ride', rideSchema);
