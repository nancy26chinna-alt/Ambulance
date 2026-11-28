const EmergencyRequest = require('../models/EmergencyRequest');
const Driver = require('../models/Driver');
const Ambulance = require('../models/Ambulance');
const SystemConfig = require('../models/SystemConfig');
const { matchNearestAmbulance } = require('../services/matchingService');
const { getRouteBetweenPoints } = require('../services/routingService');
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

const VALID_MISSION_STATUSES = [
  'On the Way',
  'Arrived at Pickup',
  'Patient Picked Up',
  'Reached Hospital',
  'Completed',
];

// GET /api/driver/profile
const getDriverProfile = async (req, res, next) => {
  try {
    const driver = await Driver.findOne({ userId: req.user._id })
      .populate('userId', 'name email phone address')
      .populate('ambulanceId');

    if (!driver) {
      res.status(404);
      return next(new Error('Driver profile not found'));
    }

    return res.json({
      success: true,
      driver,
    });
  } catch (err) {
    return next(err);
  }
};

// GET /api/driver/requests
const getDriverRequests = async (req, res, next) => {
  try {
    const driver = await Driver.findOne({ userId: req.user._id }).populate('ambulanceId');
    if (!driver) {
      res.status(404);
      return next(new Error('Driver profile not found'));
    }

    const activeRequests = await populateEmergency(
      EmergencyRequest.find({
        assignedDriver: driver._id,
        requestStatus: { $nin: ['Completed', 'Cancelled'] },
      }).sort({ createdAt: -1 })
    );

    const historyRequests = await populateEmergency(
      EmergencyRequest.find({
        assignedDriver: driver._id,
        requestStatus: { $in: ['Completed', 'Cancelled'] },
      })
        .sort({ updatedAt: -1 })
        .limit(20)
    );

    return res.json({
      success: true,
      driver,
      requests: activeRequests,
      history: historyRequests,
    });
  } catch (err) {
    return next(err);
  }
};

// PUT /api/driver/requests/:id/accept
const acceptRequest = async (req, res, next) => {
  try {
    const driver = await Driver.findOne({ userId: req.user._id }).populate('ambulanceId');
    if (!driver) {
      res.status(404);
      return next(new Error('Driver profile not found'));
    }

    const emergency = await EmergencyRequest.findById(req.params.id);
    if (!emergency) {
      res.status(404);
      return next(new Error('Emergency request not found'));
    }

    if (
      !emergency.assignedDriver ||
      emergency.assignedDriver.toString() !== driver._id.toString()
    ) {
      res.status(403);
      return next(new Error('This emergency request is not currently assigned to you'));
    }

    if (emergency.driverAccepted && emergency.requestStatus !== 'Pending') {
      res.status(400);
      return next(new Error('Emergency request has already been accepted'));
    }

    const config = await SystemConfig.findOne({ key: 'default' });
    const avgSpeed = config?.averageUrbanSpeedKmph || 38;
    const emailEnabled = config ? config.emailNotificationsEnabled : true;

    const fromLat = driver.ambulanceId?.currentLocation?.lat ?? driver.currentLocation.lat;
    const fromLng = driver.ambulanceId?.currentLocation?.lng ?? driver.currentLocation.lng;
    const route = await getRouteBetweenPoints(
      fromLat,
      fromLng,
      emergency.pickupLocation.lat,
      emergency.pickupLocation.lng,
      avgSpeed
    );

    emergency.driverAccepted = true;
    emergency.requestStatus = 'Assigned';
    emergency.acceptedAt = new Date();
    emergency.estimatedDistanceKm = route.distanceKm;
    emergency.estimatedEtaMinutes = route.etaMinutes;
    emergency.routeCoordinates = route.routeCoordinates;
    emergency.routeSource = route.source;
    emergency.statusTimeline.push({
      status: 'Assigned',
      timestamp: new Date(),
      note: `Driver ${req.user.name} accepted the emergency request.`,
      updatedBy: req.user._id,
    });
    await emergency.save();

    driver.availabilityStatus = 'Assigned';
    await driver.save();

    if (driver.ambulanceId) {
      await Ambulance.findByIdAndUpdate(driver.ambulanceId._id, {
        availabilityStatus: 'Assigned',
      });
    }

    const populated = await populateEmergency(EmergencyRequest.findById(emergency._id));

    await createAndEmitNotification({
      userId: emergency.patientId,
      title: 'Ambulance Dispatched!',
      message: `Driver ${req.user.name} (${driver.ambulanceId?.ambulanceNumber || 'Ambulance'}) accepted your request. ETA: ${route.etaMinutes} min (${route.distanceKm} km).`,
      notificationType: 'DISPATCH_ASSIGNMENT',
      relatedEmergencyId: emergency._id,
      sendEmailFlag: emailEnabled,
    });

    await notifyDispatchers({
      title: 'Driver Accepted Rescue Request',
      message: `Driver ${req.user.name} (${driver.ambulanceId?.ambulanceNumber || ''}) accepted request for ${populated.patientName}.`,
      notificationType: 'DISPATCH_ASSIGNMENT',
      relatedEmergencyId: emergency._id,
    });

    emitEmergencyUpdate('emergency:updated', populated);

    return res.json({
      success: true,
      message: 'Emergency request accepted',
      emergency: populated,
    });
  } catch (err) {
    return next(err);
  }
};

// PUT /api/driver/requests/:id/decline
const declineRequest = async (req, res, next) => {
  try {
    const driver = await Driver.findOne({ userId: req.user._id }).populate('ambulanceId');
    if (!driver) {
      res.status(404);
      return next(new Error('Driver profile not found'));
    }

    const emergency = await EmergencyRequest.findById(req.params.id);
    if (!emergency) {
      res.status(404);
      return next(new Error('Emergency request not found'));
    }

    if (
      !emergency.assignedDriver ||
      emergency.assignedDriver.toString() !== driver._id.toString()
    ) {
      res.status(403);
      return next(new Error('This emergency request is not assigned to you'));
    }

    // Record decline and free driver/ambulance if needed
    if (!emergency.declinedDrivers.some((id) => id.toString() === driver._id.toString())) {
      emergency.declinedDrivers.push(driver._id);
    }

    emergency.assignedDriver = null;
    emergency.assignedAmbulance = null;
    emergency.driverAccepted = false;
    emergency.requestStatus = 'Pending';
    emergency.statusTimeline.push({
      status: 'Driver Declined',
      timestamp: new Date(),
      note: `Driver ${req.user.name} declined (${req.body.reason || 'Unavailable'}). Searching next nearest ambulance.`,
      updatedBy: req.user._id,
    });

    driver.availabilityStatus = 'Available';
    await driver.save();
    if (driver.ambulanceId) {
      await Ambulance.findByIdAndUpdate(driver.ambulanceId._id, {
        availabilityStatus: 'Available',
      });
    }

    // Re-run intelligent matching excluding declined drivers
    const nextMatch = await matchNearestAmbulance({
      lat: emergency.pickupLocation.lat,
      lng: emergency.pickupLocation.lng,
      patientCondition: emergency.patientCondition,
      excludeDriverIds: emergency.declinedDrivers,
    });

    if (nextMatch) {
      emergency.assignedAmbulance = nextMatch.ambulance._id;
      emergency.assignedDriver = nextMatch.driver._id;
      emergency.estimatedDistanceKm = nextMatch.distanceKm;
      emergency.estimatedEtaMinutes = nextMatch.etaMinutes;
      emergency.routeCoordinates = nextMatch.routeCoordinates;
      emergency.routeSource = nextMatch.routeSource;
      emergency.statusTimeline.push({
        status: 'Re-Matched',
        timestamp: new Date(),
        note: `Re-routed to next nearest ambulance ${nextMatch.ambulance.ambulanceNumber} (${nextMatch.distanceKm} km away).`,
        updatedBy: req.user._id,
      });
    } else {
      emergency.statusTimeline.push({
        status: 'No Backup Ambulance',
        timestamp: new Date(),
        note: 'No additional available ambulance found automatically. Dispatcher alerted.',
        updatedBy: req.user._id,
      });
    }

    await emergency.save();
    const populated = await populateEmergency(EmergencyRequest.findById(emergency._id));

    if (nextMatch && nextMatch.driver?.userId) {
      await createAndEmitNotification({
        userId: nextMatch.driver.userId._id,
        title: `Urgent Re-Dispatched Request (${populated.priority})`,
        message: `Patient ${populated.patientName} at ${populated.pickupLocation.address} (${nextMatch.distanceKm} km).`,
        notificationType: 'DISPATCH_ASSIGNMENT',
        relatedEmergencyId: populated._id,
      });
    }

    await notifyDispatchers({
      title: 'Driver Declined – Re-Matching',
      message: `Driver ${req.user.name} declined request for ${populated.patientName}. ${
        nextMatch
          ? `Re-matched to ${nextMatch.ambulance.ambulanceNumber}.`
          : 'No backup ambulance found — manual intervention required.'
      }`,
      notificationType: 'DRIVER_DECLINED',
      relatedEmergencyId: populated._id,
    });

    await createAndEmitNotification({
      userId: populated.patientId._id,
      title: 'Updating Ambulance Dispatch',
      message: nextMatch
        ? `Re-assigning your rescue to nearby ambulance ${nextMatch.ambulance.ambulanceNumber} (${nextMatch.etaMinutes} min ETA).`
        : 'Dispatcher is assigning the next available ambulance for you.',
      notificationType: 'STATUS_UPDATE',
      relatedEmergencyId: populated._id,
    });

    emitEmergencyUpdate('emergency:updated', populated);

    return res.json({
      success: true,
      message: nextMatch
        ? `Request declined and reassigned to ${nextMatch.ambulance.ambulanceNumber}`
        : 'Request declined; dispatcher alerted for manual assignment',
      emergency: populated,
    });
  } catch (err) {
    return next(err);
  }
};

// PUT /api/driver/requests/:id/status
const updateRequestStatus = async (req, res, next) => {
  try {
    const { status, handoverNotes } = req.body;
    if (!VALID_MISSION_STATUSES.includes(status)) {
      res.status(400);
      return next(
        new Error(`Invalid status. Allowed values: ${VALID_MISSION_STATUSES.join(', ')}`)
      );
    }

    const driver = await Driver.findOne({ userId: req.user._id }).populate('ambulanceId');
    if (!driver) {
      res.status(404);
      return next(new Error('Driver profile not found'));
    }

    const emergency = await EmergencyRequest.findById(req.params.id).populate(
      'destinationHospital'
    );
    if (!emergency) {
      res.status(404);
      return next(new Error('Emergency request not found'));
    }

    if (
      !emergency.assignedDriver ||
      emergency.assignedDriver.toString() !== driver._id.toString()
    ) {
      res.status(403);
      return next(new Error('Not authorized to update this emergency request'));
    }

    const config = await SystemConfig.findOne({ key: 'default' });
    const avgSpeed = config?.averageUrbanSpeedKmph || 38;
    const emailEnabled = config ? config.emailNotificationsEnabled : true;

    emergency.requestStatus = status;
    emergency.driverAccepted = true;

    // Recalculate route toward hospital once patient is picked up
    const currLat = driver.currentLocation?.lat ?? emergency.pickupLocation.lat;
    const currLng = driver.currentLocation?.lng ?? emergency.pickupLocation.lng;

    if (status === 'Patient Picked Up' && emergency.destinationHospital?.location) {
      const hospRoute = await getRouteBetweenPoints(
        currLat,
        currLng,
        emergency.destinationHospital.location.lat,
        emergency.destinationHospital.location.lng,
        avgSpeed
      );
      emergency.estimatedDistanceKm = hospRoute.distanceKm;
      emergency.estimatedEtaMinutes = hospRoute.etaMinutes;
      emergency.routeCoordinates = hospRoute.routeCoordinates;
      emergency.routeSource = hospRoute.source;
    }

    let note = `Status updated to ${status}`;
    if (status === 'Completed') {
      emergency.completedAt = new Date();
      emergency.handoverNotes =
        handoverNotes || 'Patient safely handed over to hospital emergency team.';
      note = `Patient handover confirmed: ${emergency.handoverNotes}`;
      driver.availabilityStatus = 'Available';
      driver.totalCompletedTrips = (driver.totalCompletedTrips || 0) + 1;

      if (driver.ambulanceId) {
        await Ambulance.findByIdAndUpdate(driver.ambulanceId._id, {
          availabilityStatus: 'Available',
        });
      }
    } else {
      driver.availabilityStatus = status;
      if (driver.ambulanceId) {
        await Ambulance.findByIdAndUpdate(driver.ambulanceId._id, {
          availabilityStatus: status,
        });
      }
    }

    await driver.save();

    emergency.statusTimeline.push({
      status,
      timestamp: new Date(),
      note,
      updatedBy: req.user._id,
    });
    await emergency.save();

    const populated = await populateEmergency(EmergencyRequest.findById(emergency._id));

    await createAndEmitNotification({
      userId: emergency.patientId,
      title:
        status === 'Completed'
          ? 'Hospital Handover Confirmed'
          : `Rescue Update: ${status}`,
      message:
        status === 'Completed'
          ? `Patient handover at ${populated.destinationHospital?.hospitalName || 'hospital'} confirmed. Mission completed.`
          : `Ambulance ${driver.ambulanceId?.ambulanceNumber || ''} status is now: ${status}.`,
      notificationType: status === 'Completed' ? 'HANDOVER_COMPLETE' : 'STATUS_UPDATE',
      relatedEmergencyId: emergency._id,
      sendEmailFlag: status === 'Completed' ? emailEnabled : false,
    });

    await notifyDispatchers({
      title: `Mission ${status}`,
      message: `${driver.ambulanceId?.ambulanceNumber || 'Ambulance'} (${req.user.name}) updated ${populated.patientName}'s rescue to '${status}'.`,
      notificationType: status === 'Completed' ? 'HANDOVER_COMPLETE' : 'STATUS_UPDATE',
      relatedEmergencyId: emergency._id,
    });

    emitEmergencyUpdate('emergency:updated', populated);

    return res.json({
      success: true,
      message: `Status updated to ${status}`,
      emergency: populated,
    });
  } catch (err) {
    return next(err);
  }
};

// PUT /api/driver/location
const updateDriverLocation = async (req, res, next) => {
  try {
    const lat = Number(req.body.lat);
    const lng = Number(req.body.lng);
    const address = req.body.address;

    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      res.status(400);
      return next(new Error('Valid numeric lat and lng are required'));
    }

    const driver = await Driver.findOne({ userId: req.user._id });
    if (!driver) {
      res.status(404);
      return next(new Error('Driver profile not found'));
    }

    const locationUpdate = {
      type: 'Point',
      coordinates: [lng, lat],
      lat,
      lng,
      address: address || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      updatedAt: new Date(),
    };

    driver.currentLocation = locationUpdate;
    await driver.save();

    let updatedAmbulance = null;
    if (driver.ambulanceId) {
      updatedAmbulance = await Ambulance.findByIdAndUpdate(
        driver.ambulanceId,
        { currentLocation: locationUpdate },
        { new: true }
      );
    }

    // Update active emergency ETA & route if driver is currently on a mission
    const activeEmergency = await EmergencyRequest.findOne({
      assignedDriver: driver._id,
      requestStatus: {
        $in: ['Assigned', 'On the Way', 'Arrived at Pickup', 'Patient Picked Up'],
      },
    }).populate('destinationHospital');

    if (activeEmergency) {
      const config = await SystemConfig.findOne({ key: 'default' });
      const avgSpeed = config?.averageUrbanSpeedKmph || 38;

      const target =
        activeEmergency.requestStatus === 'Patient Picked Up' &&
        activeEmergency.destinationHospital?.location
          ? activeEmergency.destinationHospital.location
          : activeEmergency.pickupLocation;

      const route = await getRouteBetweenPoints(
        lat,
        lng,
        target.lat,
        target.lng,
        avgSpeed
      );
      activeEmergency.estimatedDistanceKm = route.distanceKm;
      activeEmergency.estimatedEtaMinutes = route.etaMinutes;
      activeEmergency.routeCoordinates = route.routeCoordinates;
      activeEmergency.routeSource = route.source;
      await activeEmergency.save();

      const populated = await populateEmergency(
        EmergencyRequest.findById(activeEmergency._id)
      );
      emitEmergencyUpdate('ambulance:location', populated, {
        location: locationUpdate,
        ambulanceId: updatedAmbulance?._id,
      });
    } else {
      const { getIO } = require('../config/socket');
      const io = getIO();
      if (io) {
        io.to('dispatchers').emit('ambulance:location', {
          ambulanceId: updatedAmbulance?._id,
          driverId: driver._id,
          location: locationUpdate,
        });
      }
    }

    return res.json({
      success: true,
      message: 'GPS location updated',
      location: locationUpdate,
      ambulance: updatedAmbulance,
    });
  } catch (err) {
    return next(err);
  }
};

// PUT /api/driver/availability
const updateAvailability = async (req, res, next) => {
  try {
    const { availabilityStatus } = req.body;
    if (!['Available', 'Offline'].includes(availabilityStatus)) {
      res.status(400);
      return next(new Error("Driver availability toggle only accepts 'Available' or 'Offline'"));
    }

    const driver = await Driver.findOne({ userId: req.user._id });
    if (!driver) {
      res.status(404);
      return next(new Error('Driver profile not found'));
    }

    const busy = await EmergencyRequest.findOne({
      assignedDriver: driver._id,
      requestStatus: { $in: ['Assigned', 'On the Way', 'Arrived at Pickup', 'Patient Picked Up', 'Reached Hospital'] },
    });
    if (busy) {
      res.status(400);
      return next(new Error('Cannot change availability while on an active emergency mission'));
    }

    driver.availabilityStatus = availabilityStatus;
    await driver.save();

    if (driver.ambulanceId) {
      await Ambulance.findByIdAndUpdate(driver.ambulanceId, {
        availabilityStatus: availabilityStatus === 'Offline' ? 'Maintenance' : 'Available',
      });
    }

    return res.json({
      success: true,
      message: `Driver status set to ${availabilityStatus}`,
      driver,
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getDriverProfile,
  getDriverRequests,
  acceptRequest,
  declineRequest,
  updateRequestStatus,
  updateDriverLocation,
  updateAvailability,
};
