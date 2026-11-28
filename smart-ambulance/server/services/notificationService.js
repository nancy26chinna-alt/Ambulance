const Notification = require('../models/Notification');
const User = require('../models/User');
const { getIO } = require('../config/socket');
const { sendEmail } = require('./emailService');

const createAndEmitNotification = async ({
  userId,
  title,
  message,
  notificationType = 'SYSTEM',
  relatedEmergencyId = null,
  emailSubject = null,
  sendEmailFlag = false,
}) => {
  if (!userId) return null;

  const notification = await Notification.create({
    userId,
    title,
    message,
    notificationType,
    relatedEmergencyId,
  });

  const io = getIO();
  if (io) {
    io.to(`user:${userId.toString()}`).emit('notification:new', notification);
  }

  if (sendEmailFlag) {
    const user = await User.findById(userId).select('email name');
    if (user && user.email) {
      await sendEmail({
        to: user.email,
        subject: emailSubject || `[Smart Ambulance] ${title}`,
        text: `Hello ${user.name},\n\n${message}\n\n- Smart Ambulance Dispatch System`,
      });
    }
  }

  return notification;
};

const notifyDispatchers = async ({
  title,
  message,
  notificationType = 'SOS_ALERT',
  relatedEmergencyId = null,
  sendEmailFlag = false,
}) => {
  const admins = await User.find({ role: 'admin', isActive: true }).select('_id email name');
  const results = [];

  for (const admin of admins) {
    const n = await createAndEmitNotification({
      userId: admin._id,
      title,
      message,
      notificationType,
      relatedEmergencyId,
      sendEmailFlag,
    });
    results.push(n);
  }

  return results;
};

const emitEmergencyUpdate = (eventName, emergencyDoc, extra = {}) => {
  const io = getIO();
  if (!io || !emergencyDoc) return;

  const payload = {
    emergency: emergencyDoc,
    ...extra,
  };

  io.to('dispatchers').emit(eventName, payload);
  io.to(`emergency:${emergencyDoc._id.toString()}`).emit(eventName, payload);

  if (emergencyDoc.patientId) {
    const pId = emergencyDoc.patientId._id
      ? emergencyDoc.patientId._id.toString()
      : emergencyDoc.patientId.toString();
    io.to(`user:${pId}`).emit(eventName, payload);
  }

  if (emergencyDoc.assignedDriver && emergencyDoc.assignedDriver.userId) {
    const dUserId = emergencyDoc.assignedDriver.userId._id
      ? emergencyDoc.assignedDriver.userId._id.toString()
      : emergencyDoc.assignedDriver.userId.toString();
    io.to(`user:${dUserId}`).emit(eventName, payload);
  }
};

module.exports = {
  createAndEmitNotification,
  notifyDispatchers,
  emitEmergencyUpdate,
};
