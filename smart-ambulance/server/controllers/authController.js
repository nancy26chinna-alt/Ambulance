const crypto = require('crypto');
const { validationResult } = require('express-validator');
const User = require('../models/User');
const Driver = require('../models/Driver');
const Ambulance = require('../models/Ambulance');
const generateToken = require('../utils/generateToken');
const { sendEmail } = require('../services/emailService');

const buildAuthResponse = async (user) => {
  let driverProfile = null;
  if (user.role === 'driver') {
    driverProfile = await Driver.findOne({ userId: user._id }).populate('ambulanceId');
  }
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    address: user.address,
    driverProfile,
  };
};

// POST /api/auth/register
const register = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400);
      return next(new Error(errors.array().map((e) => e.msg).join('; ')));
    }

    const {
      name,
      email,
      phone,
      password,
      role = 'patient',
      address = '',
      licenseNumber,
      ambulanceNumber,
      vehicleType,
      lat,
      lng,
    } = req.body;

    // Prevent arbitrary admin self-registration unless no admin exists yet
    let assignedRole = role;
    if (assignedRole === 'admin') {
      const existingAdmin = await User.findOne({ role: 'admin' });
      if (existingAdmin) {
        res.status(403);
        return next(
          new Error('Admin accounts can only be created by an existing administrator.')
        );
      }
    }

    if (!['patient', 'driver', 'admin'].includes(assignedRole)) {
      res.status(400);
      return next(new Error('Invalid role specified'));
    }

    const userExists = await User.findOne({ email: email.toLowerCase() });
    if (userExists) {
      res.status(409);
      return next(new Error('An account with this email already exists'));
    }

    if (assignedRole === 'driver' && !licenseNumber) {
      res.status(400);
      return next(new Error('Driver license number is required for driver registration'));
    }

    const user = await User.create({
      name,
      email: email.toLowerCase(),
      phone,
      password,
      role: assignedRole,
      address,
    });

    if (assignedRole === 'driver') {
      const driverLat = typeof lat === 'number' ? lat : 28.6139;
      const driverLng = typeof lng === 'number' ? lng : 77.209;

      const driver = await Driver.create({
        userId: user._id,
        licenseNumber,
        availabilityStatus: 'Available',
        currentLocation: {
          type: 'Point',
          coordinates: [driverLng, driverLat],
          lat: driverLat,
          lng: driverLng,
          address: address || 'Active Duty Zone',
          updatedAt: new Date(),
        },
      });

      if (ambulanceNumber) {
        const cleanNumber = ambulanceNumber.toUpperCase().trim();
        let ambulance = await Ambulance.findOne({ ambulanceNumber: cleanNumber });
        if (!ambulance) {
          ambulance = await Ambulance.create({
            ambulanceNumber: cleanNumber,
            vehicleType: vehicleType || 'Advanced Life Support (ALS)',
            driverId: driver._id,
            availabilityStatus: 'Available',
            currentLocation: driver.currentLocation,
          });
        } else if (!ambulance.driverId) {
          ambulance.driverId = driver._id;
          await ambulance.save();
        }
        driver.ambulanceId = ambulance._id;
        await driver.save();
      }
    }

    const token = generateToken(user._id);
    const userData = await buildAuthResponse(user);

    return res.status(201).json({
      success: true,
      message: 'Registration successful',
      token,
      user: userData,
    });
  } catch (err) {
    return next(err);
  }
};

// POST /api/auth/login
const login = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400);
      return next(new Error(errors.array().map((e) => e.msg).join('; ')));
    }

    const { email, password } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');

    if (!user || !(await user.matchPassword(password))) {
      res.status(401);
      return next(new Error('Invalid email or password'));
    }

    if (!user.isActive) {
      res.status(403);
      return next(new Error('Your account has been deactivated. Contact the administrator.'));
    }

    const token = generateToken(user._id);
    const userData = await buildAuthResponse(user);

    return res.json({
      success: true,
      message: 'Login successful',
      token,
      user: userData,
    });
  } catch (err) {
    return next(err);
  }
};

// POST /api/auth/logout
const logout = async (req, res) => {
  res.json({
    success: true,
    message: 'Logged out successfully',
  });
};

// GET /api/auth/me
const getMe = async (req, res, next) => {
  try {
    const userData = await buildAuthResponse(req.user);
    return res.json({
      success: true,
      user: userData,
    });
  } catch (err) {
    return next(err);
  }
};

// PUT /api/auth/profile
const updateProfile = async (req, res, next) => {
  try {
    const { name, phone, address, licenseNumber } = req.body;
    const user = await User.findById(req.user._id);
    if (!user) {
      res.status(404);
      return next(new Error('User not found'));
    }

    if (name) user.name = name;
    if (phone) user.phone = phone;
    if (address !== undefined) user.address = address;
    await user.save();

    if (user.role === 'driver' && licenseNumber) {
      await Driver.findOneAndUpdate(
        { userId: user._id },
        { licenseNumber },
        { new: true }
      );
    }

    const userData = await buildAuthResponse(user);
    return res.json({
      success: true,
      message: 'Profile updated successfully',
      user: userData,
    });
  } catch (err) {
    return next(err);
  }
};

// POST /api/auth/forgot-password
const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email) {
      res.status(400);
      return next(new Error('Email address is required'));
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      // Do not leak user existence in production, but provide clear response
      return res.json({
        success: true,
        message: 'If an account matches that email, password reset instructions have been sent.',
      });
    }

    const resetToken = user.getResetPasswordToken();
    await user.save({ validateBeforeSave: false });

    const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    const resetUrl = `${clientUrl}/reset-password/${resetToken}`;

    const emailResult = await sendEmail({
      to: user.email,
      subject: 'Smart Ambulance – Password Reset Request',
      text: `You requested a password reset. Open this link within 15 minutes:\n\n${resetUrl}\n\nReset Token: ${resetToken}`,
    });

    return res.json({
      success: true,
      message: 'Password reset instructions generated.',
      // Expose token only in local/demo mode when SMTP is not configured
      demoResetToken: emailResult.mode === 'demo-json' ? resetToken : undefined,
    });
  } catch (err) {
    return next(err);
  }
};

// POST /api/auth/reset-password/:token
const resetPassword = async (req, res, next) => {
  try {
    const { password } = req.body;
    if (!password || password.length < 6) {
      res.status(400);
      return next(new Error('New password must be at least 6 characters'));
    }

    const hashedToken = crypto
      .createHash('sha256')
      .update(req.params.token)
      .digest('hex');

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpire: { $gt: Date.now() },
    });

    if (!user) {
      res.status(400);
      return next(new Error('Invalid or expired password reset token'));
    }

    user.password = password;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;
    await user.save();

    return res.json({
      success: true,
      message: 'Password reset successful. You can now log in.',
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  register,
  login,
  logout,
  getMe,
  updateProfile,
  forgotPassword,
  resetPassword,
};
