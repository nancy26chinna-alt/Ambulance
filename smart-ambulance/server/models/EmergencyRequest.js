const mongoose = require('mongoose');

const pickupLocationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
    },
    coordinates: {
      type: [Number], // [lng, lat]
      required: true,
    },
    lat: {
      type: Number,
      required: true,
    },
    lng: {
      type: Number,
      required: true,
    },
    address: {
      type: String,
      trim: true,
      default: 'Selected GPS Location',
    },
  },
  { _id: false }
);

const statusTimelineSchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
    note: { type: String, default: '' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { _id: false }
);

const emergencyRequestSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    patientName: {
      type: String,
      required: [true, 'Patient name is required'],
      trim: true,
    },
    contactNumber: {
      type: String,
      required: [true, 'Contact number is required'],
      trim: true,
    },
    pickupLocation: {
      type: pickupLocationSchema,
      required: true,
    },
    destinationHospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      default: null,
    },
    patientCondition: {
      type: String,
      enum: ['Critical', 'Serious', 'Moderate', 'General Emergency'],
      required: true,
    },
    emergencyDescription: {
      type: String,
      required: [true, 'Emergency description is required'],
      trim: true,
      maxlength: 1000,
    },
    assignedAmbulance: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ambulance',
      default: null,
      index: true,
    },
    assignedDriver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver',
      default: null,
      index: true,
    },
    declinedDrivers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Driver',
      },
    ],
    driverAccepted: {
      type: Boolean,
      default: false,
    },
    priority: {
      type: String,
      enum: ['Critical', 'High', 'Medium', 'Low'],
      default: 'High',
      index: true,
    },
    requestStatus: {
      type: String,
      enum: [
        'Pending',
        'Assigned',
        'On the Way',
        'Arrived at Pickup',
        'Patient Picked Up',
        'Reached Hospital',
        'Completed',
        'Cancelled',
        'No Ambulance Available',
      ],
      default: 'Pending',
      index: true,
    },
    estimatedDistanceKm: {
      type: Number,
      default: null,
    },
    estimatedEtaMinutes: {
      type: Number,
      default: null,
    },
    routeCoordinates: {
      type: [[Number]], // Array of [lat, lng]
      default: [],
    },
    routeSource: {
      type: String,
      default: 'Haversine',
    },
    statusTimeline: {
      type: [statusTimelineSchema],
      default: [],
    },
    handoverNotes: {
      type: String,
      default: '',
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

emergencyRequestSchema.index({ pickupLocation: '2dsphere' });
emergencyRequestSchema.index({ createdAt: -1 });

module.exports = mongoose.model('EmergencyRequest', emergencyRequestSchema);
