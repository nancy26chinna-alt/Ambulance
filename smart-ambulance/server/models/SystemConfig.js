const mongoose = require('mongoose');

const systemConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'default',
      unique: true,
    },
    autoDispatchEnabled: {
      type: Boolean,
      default: true,
    },
    maxSearchRadiusKm: {
      type: Number,
      default: 50,
    },
    averageUrbanSpeedKmph: {
      type: Number,
      default: 38,
    },
    emailNotificationsEnabled: {
      type: Boolean,
      default: true,
    },
    emergencyHotline: {
      type: String,
      default: '108 / 112',
    },
    defaultMapCenter: {
      lat: { type: Number, default: 28.6139 },
      lng: { type: Number, default: 77.209 },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SystemConfig', systemConfigSchema);
