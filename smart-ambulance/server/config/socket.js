const jwt = require('jsonwebtoken');
const User = require('../models/User');

let ioInstance = null;

const initSocket = (httpServer) => {
  const { Server } = require('socket.io');
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || 'http://localhost:5173',
      methods: ['GET', 'POST', 'PUT', 'DELETE'],
      credentials: true,
    },
  });

  // Authenticate socket connections when JWT token is supplied
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) {
        return next(new Error('Authentication token required'));
      }
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('_id name role email');
      if (!user) {
        return next(new Error('User not found'));
      }
      socket.user = user;
      return next();
    } catch (err) {
      return next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.user._id.toString();
    const role = socket.user.role;

    // Join personal room and role broadcast room
    socket.join(`user:${userId}`);
    socket.join(`role:${role}`);

    if (role === 'admin') {
      socket.join('dispatchers');
    }

    // Allow patient/dispatcher/driver to subscribe to a specific emergency room
    socket.on('emergency:join', (emergencyId) => {
      if (emergencyId) {
        socket.join(`emergency:${emergencyId}`);
      }
    });

    socket.on('emergency:leave', (emergencyId) => {
      if (emergencyId) {
        socket.leave(`emergency:${emergencyId}`);
      }
    });

    socket.on('disconnect', () => {
      // Socket.IO automatically cleans up rooms
    });
  });

  ioInstance = io;
  return io;
};

const getIO = () => ioInstance;

module.exports = { initSocket, getIO };
