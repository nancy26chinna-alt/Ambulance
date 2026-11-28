const Notification = require('../models/Notification');

// GET /api/notifications
const getMyNotifications = async (req, res, next) => {
  try {
    const notifications = await Notification.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(30);

    const unreadCount = await Notification.countDocuments({
      userId: req.user._id,
      readStatus: false,
    });

    return res.json({
      success: true,
      unreadCount,
      notifications,
    });
  } catch (err) {
    return next(err);
  }
};

// PUT /api/notifications/:id/read
const markAsRead = async (req, res, next) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { readStatus: true },
      { new: true }
    );
    if (!notification) {
      res.status(404);
      return next(new Error('Notification not found'));
    }
    return res.json({ success: true, notification });
  } catch (err) {
    return next(err);
  }
};

// PUT /api/notifications/read-all
const markAllAsRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      { userId: req.user._id, readStatus: false },
      { readStatus: true }
    );
    return res.json({ success: true, message: 'All notifications marked as read' });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getMyNotifications,
  markAsRead,
  markAllAsRead,
};
