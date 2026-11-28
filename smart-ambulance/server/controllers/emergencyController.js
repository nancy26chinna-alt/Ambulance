const { validationResult } = require('express-validator');
const EmergencyRequest = require('../models/EmergencyRequest');
const Ambulance = require('../models/Ambulance');
const Driver = require('../models/Driver');
const Hospital = require('../models/Hospital');
const SystemConfig = require('../models/SystemConfig');
const { mapConditionToPriority } = require('../utils/geo');
const {
  findRankedAvailableAmbulances,
  findNearestHospital,
  matchNearestAmbulance,
} = require('../services/matchingService');
const {
  createAndEmitNotification,
  notifyDispatchers,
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

// POST /api/emergencies
const createEmergency = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400);
      return next(new Error(errors.array().map((e) => e.msg).join('; ')));
    }

    const {
      patientName,
      contactNumber,
      pickupLocation,
      patientCondition,
      emergencyDescription,
      destinationHospitalId,
    } = req.body;

    const lat = Number(pickupLocation?.lat);
    const lng = Number(pickupLocation?.lng);
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      res.status(400);
      return next(new Error('Valid pickup latitude and longitude are required'));
    }

    const priority = mapConditionToPriority(patientCondition);

    let destinationHospital = null;
    if (destinationHospitalId) {
      destinationHospital = await Hospital.findById(destinationHospitalId);
    }
    if (!destinationHospital) {
      const nearestHosp = await findNearestHospital(lat, lng);
      destinationHospital = nearestHosp ? nearestHosp.hospital : null;
    }

    const config = await SystemConfig.findOne({ key: 'default' });
    const autoDispatchEnabled = config ? config.autoDispatchEnabled : true;
    const emailEnabled = config ? config.emailNotificationsEnabled : true;

    const emergency = await EmergencyRequest.create({
      patientId: req.user._id,
      patientName: patientName || req.user.name,
      contactNumber: contactNumber || req.user.phone,
      pickupLocation: {
        type: 'Point',
        coordinates: [lng, lat],
        lat,
        lng,
        address: pickupLocation.address || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      },
      destinationHospital: destinationHospital ? destinationHospital._id : null,
      patientCondition,
      emergencyDescription,
      priority,
      requestStatus: 'Pending',
      statusTimeline: [
        {
          status: 'Pending',
          timestamp: new Date(),
          note: `SOS Emergency submitted (${patientCondition})`,
          updatedBy: req.user._id,
        },
      ],
    });

    let matchResult = null;
    if (autoDispatchEnabled) {
      matchResult = await matchNearestAmbulance({
        lat,
        lng,
        patientCondition,
      });

      if (matchResult) {
        emergency.assignedAmbulance = matchResult.ambulance._id;
        emergency.assignedDriver = matchResult.driver._id;
        emergency.estimatedDistanceKm = matchResult.distanceKm;
        emergency.estimatedEtaMinutes = matchResult.etaMinutes;
        emergency.routeCoordinates = matchResult.routeCoordinates;
        emergency.routeSource = matchResult.routeSource;
        emergency.statusTimeline.push({
          status: 'Driver Notified',
          timestamp: new Date(),
          note: `Nearest ambulance ${matchResult.ambulance.ambulanceNumber} matched (${matchResult.distanceKm} km away, ETA ~${matchResult.etaMinutes} min). Awaiting driver acceptance.`,
          updatedBy: req.user._id,
        });
        await emergency.save();
      } else {
        emergency.statusTimeline.push({
          status: 'No Ambulance Auto-Matched',
          timestamp: new Date(),
          note: 'No available ambulance found in range; escalated to emergency dispatcher.',
          updatedBy: req.user._id,
        });
        await emergency.save();
      }
    }

    const populated = await populateEmergency(EmergencyRequest.findById(emergency._id));

    // Notify dispatcher(s)
    await notifyDispatchers({
      title: `New ${priority} SOS Request`,
      message: `${populated.patientName} (${patientCondition}) requested an ambulance at ${populated.pickupLocation.address}.${
        matchResult
          ? ` Matched with ${matchResult.ambulance.ambulanceNumber} (${matchResult.distanceKm} km).`
          : ' Requires manual dispatch.'
      }`,
      notificationType: 'SOS_ALERT',
      relatedEmergencyId: populated._id,
      sendEmailFlag: emailEnabled,
    });

    // Notify matched driver
    if (matchResult && matchResult.driver?.userId) {
      await createAndEmitNotification({
        userId: matchResult.driver.userId._id,
        title: `New Rescue Request (${priority})`,
        message: `Patient ${populated.patientName} (${patientCondition}) at ${populated.pickupLocation.address} — ${matchResult.distanceKm} km away (ETA ${matchResult.etaMinutes} min).`,
        notificationType: 'DISPATCH_ASSIGNMENT',
        relatedEmergencyId: populated._id,
        sendEmailFlag: emailEnabled,
      });
    }

    // Notify patient
    await createAndEmitNotification({
      userId: req.user._id,
      title: 'SOS Request Received',
      message: matchResult
        ? `Emergency logged. Nearest ambulance ${matchResult.ambulance.ambulanceNumber} (${matchResult.distanceKm} km) has been alerted.`
        : 'Emergency logged. Dispatch center is locating an available ambulance for you.',
      notificationType: 'STATUS_UPDATE',
      relatedEmergencyId: populated._id,
    });

    emitEmergencyUpdate('emergency:new', populated, { matchResult: !!matchResult });

    return res.status(201).json({
      success: true,
      message: matchResult
        ? 'SOS submitted and nearest available ambulance notified.'
        : 'SOS submitted. Dispatcher alerted to assign an ambulance.',
      emergency: populated,
      matchedAmbulance: matchResult
        ? {
            ambulanceNumber: matchResult.ambulance.ambulanceNumber,
            vehicleType: matchResult.ambulance.vehicleType,
            distanceKm: matchResult.distanceKm,
            etaMinutes: matchResult.etaMinutes,
            driverName: matchResult.driver.userId?.name,
          }
        : null,
    });
  } catch (err) {
    return next(err);
  }
};

// GET /api/emergencies/my-requests
const getMyRequests = async (req, res, next) => {
  try {
    const requests = await populateEmergency(
      EmergencyRequest.find({ patientId: req.user._id }).sort({ createdAt: -1 })
    );

    return res.json({
      success: true,
      count: requests.length,
      emergencies: requests,
    });
  } catch (err) {
    return next(err);
  }
};

// GET /api/emergencies/:id
const getEmergencyById = async (req, res, next) => {
  try {
    const emergency = await populateEmergency(EmergencyRequest.findById(req.params.id));
    if (!emergency) {
      res.status(404);
      return next(new Error('Emergency request not found'));
    }

    // Role authorization check
    if (req.user.role === 'patient') {
      if (emergency.patientId._id.toString() !== req.user._id.toString()) {
        res.status(403);
        return next(new Error('Not authorized to view this emergency request'));
      }
    } else if (req.user.role === 'driver') {
      const driver = await Driver.findOne({ userId: req.user._id });
      const isAssigned =
        driver &&
        emergency.assignedDriver &&
        emergency.assignedDriver._id.toString() === driver._id.toString();
      if (!isAssigned) {
        res.status(403);
        return next(new Error('Not authorized to view an emergency assigned to another driver'));
      }
    }

    return res.json({
      success: true,
      emergency,
    });
  } catch (err) {
    return next(err);
  }
};

// PUT /api/emergencies/:id/cancel
const cancelEmergency = async (req, res, next) => {
  try {
    const emergency = await EmergencyRequest.findById(req.params.id);
    if (!emergency) {
      res.status(404);
      return next(new Error('Emergency request not found'));
    }

    if (
      req.user.role === 'patient' &&
      emergency.patientId.toString() !== req.user._id.toString()
    ) {
      res.status(403);
      return next(new Error('Not authorized to cancel this emergency request'));
    }

    if (['Patient Picked Up', 'Reached Hospital', 'Completed', 'Cancelled'].includes(emergency.requestStatus)) {
      res.status(400);
      return next(new Error(`Cannot cancel request in '${emergency.requestStatus}' status`));
    }

    if (emergency.assignedAmbulance) {
      await Ambulance.findByIdAndUpdate(emergency.assignedAmbulance, {
        availabilityStatus: 'Available',
      });
    }
    if (emergency.assignedDriver) {
      await Driver.findByIdAndUpdate(emergency.assignedDriver, {
        availabilityStatus: 'Available',
      });
    }

    emergency.requestStatus = 'Cancelled';
    emergency.statusTimeline.push({
      status: 'Cancelled',
      timestamp: new Date(),
      note: 'Emergency request cancelled by user',
      updatedBy: req.user._id,
    });
    await emergency.save();

    const populated = await populateEmergency(EmergencyRequest.findById(emergency._id));
    emitEmergencyUpdate('emergency:updated', populated);

    await notifyDispatchers({
      title: 'Emergency Cancelled',
      message: `Request for ${populated.patientName} was cancelled.`,
      notificationType: 'STATUS_UPDATE',
      relatedEmergencyId: populated._id,
    });

    return res.json({
      success: true,
      message: 'Emergency request cancelled',
      emergency: populated,
    });
  } catch (err) {
    return next(err);
  }
};

// GET /api/ambulances/nearby?lat=...&lng=...&condition=...
const getNearbyAmbulances = async (req, res, next) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const condition = req.query.condition || 'General Emergency';

    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      res.status(400);
      return next(new Error('Valid lat and lng query parameters are required'));
    }

    const ranked = await findRankedAvailableAmbulances({
      lat,
      lng,
      patientCondition: condition,
    });

    const formatted = ranked.map((item) => ({
      _id: item.ambulance._id,
      ambulanceNumber: item.ambulance.ambulanceNumber,
      vehicleType: item.ambulance.vehicleType,
      availabilityStatus: item.ambulance.availabilityStatus,
      currentLocation: item.ambulance.currentLocation,
      equipment: item.ambulance.equipment,
      distanceKm: item.distanceKm,
      etaMinutes: item.etaMinutes,
      driver: {
        _id: item.driver._id,
        name: item.driver.userId?.name,
        phone: item.driver.userId?.phone,
        licenseNumber: item.driver.licenseNumber,
      },
    }));

    return res.json({
      success: true,
      count: formatted.length,
      ambulances: formatted,
    });
  } catch (err) {
    return next(err);
  }
};

// GET /api/hospitals
const getActiveHospitals = async (req, res, next) => {
  try {
    const hospitals = await Hospital.find({ isActive: true }).sort({ hospitalName: 1 });
    return res.json({
      success: true,
      count: hospitals.length,
      hospitals,
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  createEmergency,
  getMyRequests,
  getEmergencyById,
  cancelEmergency,
  getNearbyAmbulances,
  getActiveHospitals,
};
