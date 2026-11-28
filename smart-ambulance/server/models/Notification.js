const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      default: 'Emergency Update',
    },
    message: {
      type: String,
      required: [true, 'Notification message is required'],
    },
    notificationType: {
      type: String,
      enum: [
        'SOS_ALERT',
        'DISPATCH_ASSIGNMENT',
        'STATUS_UPDATE',
        'DRIVER_DECLINED',
        'HANDOVER_COMPLETE',
        'SYSTEM',
      ],
      default: 'SYSTEM',
    },
    relatedEmergencyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EmergencyRequest',
      default: null,
    },
    readStatus: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

notificationSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
