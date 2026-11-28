const EmergencyRequest = require('../models/EmergencyRequest');
const Ambulance = require('../models/Ambulance');
const Driver = require('../models/Driver');
const Hospital = require('../models/Hospital');
const User = require('../models/User');
const SystemConfig = require('../models/SystemConfig');
const { getRouteBetweenPoints } = require('../services/routingService');
const {
  createAndEmitNotification,
  emitEmergencyUpdate,
} = require('../services/notificationService');

const populateEmergency = (query) =>
  query
    .populate('patientId', 'name email phone')
    .populate('destinationHospital')
    .populate('assignedAmbulance')
    .populate({
      path: 'assignedDriver',
      populate: { path: 'userId', select: 'name email phone' },
    });

// GET /api/admin/dashboard
const getDashboardStats = async (req, res, next) => {
  try {
    const [
      totalRequests,
      activeEmergencies,
      pendingRequests,
      completedOperations,
      availableAmbulances,
      busyAmbulances,
      totalAmbulances,
      totalHospitals,
      recentEmergencies,
      ambulances,
      hospitals,
    ] = await Promise.all([
      EmergencyRequest.countDocuments(),
      EmergencyRequest.countDocuments({
        requestStatus: {
          $in: ['Assigned', 'On the Way', 'Arrived at Pickup', 'Patient Picked Up', 'Reached Hospital'],
        },
      }),
      EmergencyRequest.countDocuments({
        requestStatus: { $in: ['Pending', 'No Ambulance Available'] },
      }),
      EmergencyRequest.countDocuments({ requestStatus: 'Completed' }),
      Ambulance.countDocuments({ availabilityStatus: 'Available' }),
      Ambulance.countDocuments({
        availabilityStatus: {
          $in: ['Assigned', 'On the Way', 'Arrived at Pickup', 'Patient Picked Up', 'Reached Hospital'],
        },
      }),
      Ambulance.countDocuments(),
      Hospital.countDocuments({ isActive: true }),
      populateEmergency(EmergencyRequest.find().sort({ createdAt: -1 }).limit(15)),
      Ambulance.find().populate({
        path: 'driverId',
        populate: { path: 'userId', select: 'name phone email' },
      }),
      Hospital.find({ isActive: true }),
    ]);

    return res.json({
      success: true,
      stats: {
        totalRequests,
        activeEmergencies,
        pendingRequests,
        completedOperations,
        availableAmbulances,
        busyAmbulances,
        totalAmbulances,
        totalHospitals,
      },
      recentEmergencies,
      ambulances,
      hospitals,
    });
  } catch (err) {
    return next(err);
  }
};

// GET /api/admin/emergencies
const getAllEmergencies = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status && req.query.status !== 'All') {
      filter.requestStatus = req.query.status;
    }
    if (req.query.priority && req.query.priority !== 'All') {
      filter.priority = req.query.priority;
    }

    const emergencies = await populateEmergency(
      EmergencyRequest.find(filter).sort({ createdAt: -1 })
    );

    return res.json({
      success: true,
      count: emergencies.length,
      emergencies,
    });
  } catch (err) {
    return next(err);
  }
};

// PUT /api/admin/emergencies/:id/assign
const assignAmbulance = async (req, res, next) => {
  try {
    const { ambulanceId } = req.body;
    if (!ambulanceId) {
      res.status(400);
      return next(new Error('ambulanceId is required'));
    }

    const emergency = await EmergencyRequest.findById(req.params.id);
    if (!emergency) {
      res.status(404);
      return next(new Error('Emergency request not found'));
    }

    const newAmbulance = await Ambulance.findById(ambulanceId).populate({
      path: 'driverId',
      populate: { path: 'userId', select: 'name email phone' },
    });
    if (!newAmbulance) {
      res.status(404);
      return next(new Error('Selected ambulance not found'));
    }
    if (!newAmbulance.driverId) {
      res.status(400);
      return next(new Error('Selected ambulance does not have an assigned driver'));
    }

    // Release previous ambulance & driver if reassigning
    if (
      emergency.assignedAmbulance &&
      emergency.assignedAmbulance.toString() !== newAmbulance._id.toString()
    ) {
      await Ambulance.findByIdAndUpdate(emergency.assignedAmbulance, {
        availabilityStatus: 'Available',
      });
    }
    if (
      emergency.assignedDriver &&
      emergency.assignedDriver.toString() !== newAmbulance.driverId._id.toString()
    ) {
      await Driver.findByIdAndUpdate(emergency.assignedDriver, {
        availabilityStatus: 'Available',
      });
    }

    const config = await SystemConfig.findOne({ key: 'default' });
    const avgSpeed = config?.averageUrbanSpeedKmph || 38;
    const emailEnabled = config ? config.emailNotificationsEnabled : true;

    const route = await getRouteBetweenPoints(
      newAmbulance.currentLocation.lat,
      newAmbulance.currentLocation.lng,
      emergency.pickupLocation.lat,
      emergency.pickupLocation.lng,
      avgSpeed
    );

    emergency.assignedAmbulance = newAmbulance._id;
    emergency.assignedDriver = newAmbulance.driverId._id;
    emergency.requestStatus = 'Assigned';
    emergency.driverAccepted = true;
    emergency.acceptedAt = emergency.acceptedAt || new Date();
    emergency.estimatedDistanceKm = route.distanceKm;
    emergency.estimatedEtaMinutes = route.etaMinutes;
    emergency.routeCoordinates = route.routeCoordinates;
    emergency.routeSource = route.source;
    emergency.statusTimeline.push({
      status: 'Assigned by Dispatcher',
      timestamp: new Date(),
      note: `Dispatcher ${req.user.name} assigned ${newAmbulance.ambulanceNumber} (Driver: ${newAmbulance.driverId.userId?.name || 'Driver'}).`,
      updatedBy: req.user._id,
    });
    await emergency.save();

    newAmbulance.availabilityStatus = 'Assigned';
    await newAmbulance.save();

    await Driver.findByIdAndUpdate(newAmbulance.driverId._id, {
      availabilityStatus: 'Assigned',
    });

    const populated = await populateEmergency(EmergencyRequest.findById(emergency._id));

    await createAndEmitNotification({
      userId: newAmbulance.driverId.userId?._id,
      title: `Dispatcher Assigned Mission (${populated.priority})`,
      message: `You have been assigned to ${populated.patientName} at ${populated.pickupLocation.address} (${route.distanceKm} km).`,
      notificationType: 'DISPATCH_ASSIGNMENT',
      relatedEmergencyId: populated._id,
      sendEmailFlag: emailEnabled,
    });

    await createAndEmitNotification({
      userId: populated.patientId._id,
      title: 'Ambulance Assigned by Dispatch',
      message: `Ambulance ${newAmbulance.ambulanceNumber} (${newAmbulance.driverId.userId?.name}) is assigned. ETA: ${route.etaMinutes} min.`,
      notificationType: 'DISPATCH_ASSIGNMENT',
      relatedEmergencyId: populated._id,
      sendEmailFlag: emailEnabled,
    });

    emitEmergencyUpdate('emergency:updated', populated);

    return res.json({
      success: true,
      message: `Ambulance ${newAmbulance.ambulanceNumber} assigned successfully`,
      emergency: populated,
    });
  } catch (err) {
    return next(err);
  }
};

// GET /api/admin/ambulances
const getAllAmbulances = async (req, res, next) => {
  try {
    const ambulances = await Ambulance.find()
      .populate({
        path: 'driverId',
        populate: { path: 'userId', select: 'name email phone' },
      })
      .populate('hospitalId', 'hospitalName')
      .sort({ createdAt: -1 });

    return res.json({
      success: true,
      count: ambulances.length,
      ambulances,
    });
  } catch (err) {
    return next(err);
  }
};

// POST /api/admin/ambulances
const createAmbulance = async (req, res, next) => {
  try {
    const {
      ambulanceNumber,
      vehicleType,
      driverId,
      driverName,
      driverEmail,
      driverPhone,
      driverPassword,
      licenseNumber,
      lat = 28.6139,
      lng = 77.209,
      address = 'Central Dispatch Station',
      equipment,
      hospitalId,
    } = req.body;

    if (!ambulanceNumber) {
      res.status(400);
      return next(new Error('Ambulance number is required'));
    }

    const locationObj = {
      type: 'Point',
      coordinates: [Number(lng), Number(lat)],
      lat: Number(lat),
      lng: Number(lng),
      address,
      updatedAt: new Date(),
    };

    let resolvedDriverId = driverId || null;

    // Optionally create a new driver account inline when adding an ambulance
    if (!resolvedDriverId && driverName && driverEmail && licenseNumber) {
      const existingUser = await User.findOne({ email: driverEmail.toLowerCase() });
      if (existingUser) {
        res.status(409);
        return next(new Error('A user with this driver email already exists'));
      }

      const driverUser = await User.create({
        name: driverName,
        email: driverEmail.toLowerCase(),
        phone: driverPhone || '9999999999',
        password: driverPassword || 'Driver@123',
        role: 'driver',
        address,
      });

      const createdDriver = await Driver.create({
        userId: driverUser._id,
        licenseNumber,
        availabilityStatus: 'Available',
        currentLocation: locationObj,
      });
      resolvedDriverId = createdDriver._id;
    }

    const ambulance = await Ambulance.create({
      ambulanceNumber: ambulanceNumber.toUpperCase().trim(),
      vehicleType: vehicleType || 'Advanced Life Support (ALS)',
      driverId: resolvedDriverId,
      currentLocation: locationObj,
      availabilityStatus: 'Available',
      equipment: Array.isArray(equipment)
        ? equipment
        : ['Oxygen Cylinder', 'AED Defibrillator', 'Cardiac Monitor', 'Stretcher'],
      hospitalId: hospitalId || null,
    });

    if (resolvedDriverId) {
      await Driver.findByIdAndUpdate(resolvedDriverId, {
        ambulanceId: ambulance._id,
      });
    }

    const populated = await Ambulance.findById(ambulance._id).populate({
      path: 'driverId',
      populate: { path: 'userId', select: 'name email phone' },
    });

    return res.status(201).json({
      success: true,
      message: 'Ambulance registered successfully',
      ambulance: populated,
    });
  } catch (err) {
    return next(err);
  }
};

// PUT /api/admin/ambulances/:id
const updateAmbulance = async (req, res, next) => {
  try {
    const { availabilityStatus, vehicleType, driverId, lat, lng, address, hospitalId } =
      req.body;
    const ambulance = await Ambulance.findById(req.params.id);
    if (!ambulance) {
      res.status(404);
      return next(new Error('Ambulance not found'));
    }

    if (availabilityStatus) ambulance.availabilityStatus = availabilityStatus;
    if (vehicleType) ambulance.vehicleType = vehicleType;
    if (hospitalId !== undefined) ambulance.hospitalId = hospitalId || null;

    if (lat !== undefined && lng !== undefined) {
      ambulance.currentLocation = {
        type: 'Point',
        coordinates: [Number(lng), Number(lat)],
        lat: Number(lat),
        lng: Number(lng),
        address: address || ambulance.currentLocation.address,
        updatedAt: new Date(),
      };
    }

    if (driverId !== undefined && driverId !== (ambulance.driverId?.toString() || '')) {
      if (ambulance.driverId) {
        await Driver.findByIdAndUpdate(ambulance.driverId, { ambulanceId: null });
      }
      ambulance.driverId = driverId || null;
      if (driverId) {
        await Driver.findByIdAndUpdate(driverId, { ambulanceId: ambulance._id });
      }
    }

    await ambulance.save();

    if (ambulance.driverId && availabilityStatus) {
      await Driver.findByIdAndUpdate(ambulance.driverId, {
        availabilityStatus:
          availabilityStatus === 'Maintenance' ? 'Offline' : availabilityStatus,
      });
    }

    const populated = await Ambulance.findById(ambulance._id).populate({
      path: 'driverId',
      populate: { path: 'userId', select: 'name email phone' },
    });

    return res.json({
      success: true,
      message: 'Ambulance updated successfully',
      ambulance: populated,
    });
  } catch (err) {
    return next(err);
  }
};

// DELETE /api/admin/ambulances/:id
const deleteAmbulance = async (req, res, next) => {
  try {
    const ambulance = await Ambulance.findById(req.params.id);
    if (!ambulance) {
      res.status(404);
      return next(new Error('Ambulance not found'));
    }

    if (ambulance.driverId) {
      await Driver.findByIdAndUpdate(ambulance.driverId, { ambulanceId: null });
    }
    await ambulance.deleteOne();

    return res.json({
      success: true,
      message: 'Ambulance deleted',
    });
  } catch (err) {
    return next(err);
  }
};

// GET /api/admin/reports
const getReports = async (req, res, next) => {
  try {
    const [allEmergencies, totalAmbulances, busyAmbulances] = await Promise.all([
      populateEmergency(EmergencyRequest.find().sort({ createdAt: -1 })),
      Ambulance.countDocuments(),
      Ambulance.countDocuments({
        availabilityStatus: {
          $in: ['Assigned', 'On the Way', 'Arrived at Pickup', 'Patient Picked Up', 'Reached Hospital'],
        },
      }),
    ]);

    const totalRequests = allEmergencies.length;
    const completedList = allEmergencies.filter((e) => e.requestStatus === 'Completed');
    const pendingList = allEmergencies.filter((e) =>
      ['Pending', 'No Ambulance Available'].includes(e.requestStatus)
    );
    const activeList = allEmergencies.filter((e) =>
      ['Assigned', 'On the Way', 'Arrived at Pickup', 'Patient Picked Up', 'Reached Hospital'].includes(
        e.requestStatus
      )
    );

    // Average dispatch response time (minutes from createdAt to acceptedAt)
    const responseDurations = allEmergencies
      .filter((e) => e.acceptedAt && e.createdAt)
      .map((e) => (new Date(e.acceptedAt) - new Date(e.createdAt)) / 60000);

    const avgResponseTimeMin = responseDurations.length
      ? Number(
          (
            responseDurations.reduce((sum, val) => sum + val, 0) /
            responseDurations.length
          ).toFixed(1)
        )
      : 0;

    // Average total rescue duration (minutes from createdAt to completedAt)
    const completionDurations = completedList
      .filter((e) => e.completedAt && e.createdAt)
      .map((e) => (new Date(e.completedAt) - new Date(e.createdAt)) / 60000);

    const avgCompletionTimeMin = completionDurations.length
      ? Number(
          (
            completionDurations.reduce((sum, val) => sum + val, 0) /
            completionDurations.length
          ).toFixed(1)
        )
      : 0;

    const ambulanceUtilizationPct = totalAmbulances
      ? Math.round((busyAmbulances / totalAmbulances) * 100)
      : 0;

    const byCondition = allEmergencies.reduce((acc, item) => {
      acc[item.patientCondition] = (acc[item.patientCondition] || 0) + 1;
      return acc;
    }, {});

    const byStatus = allEmergencies.reduce((acc, item) => {
      acc[item.requestStatus] = (acc[item.requestStatus] || 0) + 1;
      return acc;
    }, {});

    return res.json({
      success: true,
      report: {
        totalRequests,
        completedTransfers: completedList.length,
        pendingRequests: pendingList.length,
        activeEmergencies: activeList.length,
        avgResponseTimeMin,
        avgCompletionTimeMin,
        ambulanceUtilizationPct,
        totalAmbulances,
        busyAmbulances,
        byCondition,
        byStatus,
        history: allEmergencies,
      },
    });
  } catch (err) {
    return next(err);
  }
};

// Users, Drivers, Hospitals, Settings management
const getUsers = async (req, res, next) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    return res.json({ success: true, users });
  } catch (err) {
    return next(err);
  }
};

const updateUser = async (req, res, next) => {
  try {
    const { isActive, role } = req.body;
    const user = await User.findById(req.params.id).select('-password');
    if (!user) {
      res.status(404);
      return next(new Error('User not found'));
    }
    if (isActive !== undefined) user.isActive = isActive;
    if (role && ['patient', 'driver', 'admin'].includes(role)) user.role = role;
    await user.save();
    return res.json({ success: true, user });
  } catch (err) {
    return next(err);
  }
};

const getDrivers = async (req, res, next) => {
  try {
    const drivers = await Driver.find()
      .populate('userId', 'name email phone isActive')
      .populate('ambulanceId')
      .sort({ createdAt: -1 });
    return res.json({ success: true, drivers });
  } catch (err) {
    return next(err);
  }
};

const getHospitals = async (req, res, next) => {
  try {
    const hospitals = await Hospital.find().sort({ hospitalName: 1 });
    return res.json({ success: true, hospitals });
  } catch (err) {
    return next(err);
  }
};

const createHospital = async (req, res, next) => {
  try {
    const {
      hospitalName,
      address,
      lat,
      lng,
      contactNumber,
      emergencyBedsAvailable,
      specialties,
    } = req.body;

    if (!hospitalName || !address || lat === undefined || lng === undefined || !contactNumber) {
      res.status(400);
      return next(new Error('Hospital name, address, coordinates, and contact number are required'));
    }

    const hospital = await Hospital.create({
      hospitalName,
      address,
      location: {
        type: 'Point',
        coordinates: [Number(lng), Number(lat)],
        lat: Number(lat),
        lng: Number(lng),
      },
      contactNumber,
      emergencyBedsAvailable: Number(emergencyBedsAvailable) || 15,
      specialties: Array.isArray(specialties) ? specialties : ['Trauma Care', 'Emergency ICU'],
    });

    return res.status(201).json({
      success: true,
      message: 'Hospital added successfully',
      hospital,
    });
  } catch (err) {
    return next(err);
  }
};

const updateHospital = async (req, res, next) => {
  try {
    const { hospitalName, address, contactNumber, emergencyBedsAvailable, isActive, lat, lng } =
      req.body;
    const hospital = await Hospital.findById(req.params.id);
    if (!hospital) {
      res.status(404);
      return next(new Error('Hospital not found'));
    }

    if (hospitalName) hospital.hospitalName = hospitalName;
    if (address) hospital.address = address;
    if (contactNumber) hospital.contactNumber = contactNumber;
    if (emergencyBedsAvailable !== undefined) {
      hospital.emergencyBedsAvailable = Number(emergencyBedsAvailable);
    }
    if (isActive !== undefined) hospital.isActive = isActive;
    if (lat !== undefined && lng !== undefined) {
      hospital.location = {
        type: 'Point',
        coordinates: [Number(lng), Number(lat)],
        lat: Number(lat),
        lng: Number(lng),
      };
    }

    await hospital.save();
    return res.json({ success: true, hospital });
  } catch (err) {
    return next(err);
  }
};

const deleteHospital = async (req, res, next) => {
  try {
    await Hospital.findByIdAndDelete(req.params.id);
    return res.json({ success: true, message: 'Hospital removed' });
  } catch (err) {
    return next(err);
  }
};

const getSettings = async (req, res, next) => {
  try {
    let config = await SystemConfig.findOne({ key: 'default' });
    if (!config) {
      config = await SystemConfig.create({ key: 'default' });
    }
    return res.json({ success: true, settings: config });
  } catch (err) {
    return next(err);
  }
};

const updateSettings = async (req, res, next) => {
  try {
    const {
      autoDispatchEnabled,
      maxSearchRadiusKm,
      averageUrbanSpeedKmph,
      emailNotificationsEnabled,
      emergencyHotline,
    } = req.body;

    let config = await SystemConfig.findOne({ key: 'default' });
    if (!config) {
      config = new SystemConfig({ key: 'default' });
    }

    if (autoDispatchEnabled !== undefined) config.autoDispatchEnabled = autoDispatchEnabled;
    if (maxSearchRadiusKm !== undefined) config.maxSearchRadiusKm = Number(maxSearchRadiusKm);
    if (averageUrbanSpeedKmph !== undefined) {
      config.averageUrbanSpeedKmph = Number(averageUrbanSpeedKmph);
    }
    if (emailNotificationsEnabled !== undefined) {
      config.emailNotificationsEnabled = emailNotificationsEnabled;
    }
    if (emergencyHotline) config.emergencyHotline = emergencyHotline;

    await config.save();
    return res.json({
      success: true,
      message: 'System configuration updated',
      settings: config,
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getDashboardStats,
  getAllEmergencies,
  assignAmbulance,
  getAllAmbulances,
  createAmbulance,
  updateAmbulance,
  deleteAmbulance,
  getReports,
  getUsers,
  updateUser,
  getDrivers,
  getHospitals,
  createHospital,
  updateHospital,
  deleteHospital,
  getSettings,
  updateSettings,
};
