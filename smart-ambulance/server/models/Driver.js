const mongoose = require('mongoose');

const locationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
    },
    coordinates: {
      type: [Number], // [lng, lat]
      default: [77.209, 28.6139],
    },
    lat: {
      type: Number,
      default: 28.6139,
    },
    lng: {
      type: Number,
      default: 77.209,
    },
    address: {
      type: String,
      default: '',
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const driverSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    licenseNumber: {
      type: String,
      required: [true, 'Driver license number is required'],
      unique: true,
      trim: true,
    },
    ambulanceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ambulance',
      default: null,
    },
    availabilityStatus: {
      type: String,
      enum: [
        'Available',
        'Assigned',
        'On the Way',
        'Arrived at Pickup',
        'Patient Picked Up',
        'Reached Hospital',
        'Completed',
        'Offline',
      ],
      default: 'Available',
      index: true,
    },
    currentLocation: {
      type: locationSchema,
      default: () => ({
        type: 'Point',
        coordinates: [77.209, 28.6139],
        lat: 28.6139,
        lng: 77.209,
        address: 'Central Dispatch Zone',
        updatedAt: new Date(),
      }),
    },
    totalCompletedTrips: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

driverSchema.index({ currentLocation: '2dsphere' });

module.exports = mongoose.model('Driver', driverSchema);
