const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
  let token = null;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }

  if (!token) {
    res.status(401);
    return next(new Error('Not authorized: missing authentication token'));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      res.status(401);
      return next(new Error('Not authorized: user account no longer exists'));
    }
    if (!user.isActive) {
      res.status(403);
      return next(new Error('Account is deactivated. Contact dispatcher administrator.'));
    }
    req.user = user;
    return next();
  } catch (err) {
    res.status(401);
    return next(new Error('Not authorized: invalid or expired token'));
  }
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403);
      return next(
        new Error(
          `Access denied: role '${req.user ? req.user.role : 'unknown'}' is not permitted`
        )
      );
    }
    return next();
  };
};

module.exports = { protect, authorize };
