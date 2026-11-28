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

const ambulanceSchema = new mongoose.Schema(
  {
    ambulanceNumber: {
      type: String,
      required: [true, 'Ambulance number is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    vehicleType: {
      type: String,
      enum: [
        'Basic Life Support (BLS)',
        'Advanced Life Support (ALS)',
        'Cardiac Care Unit',
        'Neonatal ICU',
      ],
      default: 'Advanced Life Support (ALS)',
    },
    driverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver',
      default: null,
    },
    currentLocation: {
      type: locationSchema,
      default: () => ({
        type: 'Point',
        coordinates: [77.209, 28.6139],
        lat: 28.6139,
        lng: 77.209,
        address: 'Central Dispatch Station',
        updatedAt: new Date(),
      }),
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
        'Maintenance',
      ],
      default: 'Available',
      index: true,
    },
    equipment: {
      type: [String],
      default: ['Oxygen Cylinder', 'AED Defibrillator', 'First Aid Kit', 'Stretcher'],
    },
    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

ambulanceSchema.index({ currentLocation: '2dsphere' });

module.exports = mongoose.model('Ambulance', ambulanceSchema);
