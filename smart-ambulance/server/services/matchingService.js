const Ambulance = require('../models/Ambulance');
const Hospital = require('../models/Hospital');
const SystemConfig = require('../models/SystemConfig');
const { calculateDistanceKm, estimateEtaMinutes } = require('../utils/geo');
const { getRouteBetweenPoints } = require('./routingService');

/**
 * Determine suitability bonus/score adjustment based on condition & ambulance vehicleType.
 * Lower score = better match. Distance remains the primary factor.
 */
const getVehicleSuitabilityPenaltyKm = (patientCondition, vehicleType) => {
  if (patientCondition === 'Critical') {
    if (vehicleType === 'Cardiac Care Unit' || vehicleType === 'Advanced Life Support (ALS)') {
      return 0;
    }
    if (vehicleType === 'Neonatal ICU') return 1.5;
    return 3.0; // BLS slightly deprioritized only if ALS/Cardiac is similarly close
  }
  if (patientCondition === 'Serious') {
    if (vehicleType === 'Advanced Life Support (ALS)' || vehicleType === 'Cardiac Care Unit') {
      return 0;
    }
    return 1.2;
  }
  return 0;
};

/**
 * Find nearby available ambulances sorted by real Haversine distance + suitability.
 */
const findRankedAvailableAmbulances = async ({
  lat,
  lng,
  patientCondition = 'General Emergency',
  excludeDriverIds = [],
  maxRadiusKm = 100,
}) => {
  const excludedSet = new Set((excludeDriverIds || []).map((id) => id.toString()));

  const candidates = await Ambulance.find({
    availabilityStatus: 'Available',
    driverId: { $ne: null },
  }).populate({
    path: 'driverId',
    populate: {
      path: 'userId',
      select: 'name email phone isActive',
    },
  });

  const config = await SystemConfig.findOne({ key: 'default' });
  const avgSpeed = config?.averageUrbanSpeedKmph || 38;

  const ranked = [];

  for (const amb of candidates) {
    const driver = amb.driverId;
    if (!driver || !driver.userId || !driver.userId.isActive) continue;
    if (driver.availabilityStatus !== 'Available') continue;
    if (excludedSet.has(driver._id.toString())) continue;

    const ambLat = amb.currentLocation?.lat ?? driver.currentLocation?.lat;
    const ambLng = amb.currentLocation?.lng ?? driver.currentLocation?.lng;

    const distanceKm = calculateDistanceKm(lat, lng, ambLat, ambLng);
    if (distanceKm === null || distanceKm > maxRadiusKm) continue;

    const etaMinutes = estimateEtaMinutes(distanceKm, avgSpeed);
    const penaltyKm = getVehicleSuitabilityPenaltyKm(patientCondition, amb.vehicleType);

    ranked.push({
      ambulance: amb,
      driver,
      distanceKm,
      etaMinutes,
      score: Number((distanceKm + penaltyKm).toFixed(2)),
    });
  }

  ranked.sort((a, b) => a.score - b.score || a.distanceKm - b.distanceKm);
  return ranked;
};

/**
 * Find nearest active hospital to a given coordinate.
 */
const findNearestHospital = async (lat, lng) => {
  const hospitals = await Hospital.find({ isActive: true });
  if (!hospitals.length) return null;

  let nearest = null;
  let minDistance = Infinity;

  for (const hospital of hospitals) {
    const dist = calculateDistanceKm(lat, lng, hospital.location.lat, hospital.location.lng);
    if (dist !== null && dist < minDistance) {
      minDistance = dist;
      nearest = { hospital, distanceKm: dist };
    }
  }
  return nearest;
};

/**
 * Match the single nearest suitable available ambulance and compute route details.
 */
const matchNearestAmbulance = async ({
  lat,
  lng,
  patientCondition,
  excludeDriverIds = [],
}) => {
  const config = await SystemConfig.findOne({ key: 'default' });
  const maxRadiusKm = config?.maxSearchRadiusKm || 100;
  const avgSpeed = config?.averageUrbanSpeedKmph || 38;

  const ranked = await findRankedAvailableAmbulances({
    lat,
    lng,
    patientCondition,
    excludeDriverIds,
    maxRadiusKm,
  });

  if (!ranked.length) {
    return null;
  }

  const best = ranked[0];
  const ambLat = best.ambulance.currentLocation.lat;
  const ambLng = best.ambulance.currentLocation.lng;

  const route = await getRouteBetweenPoints(ambLat, ambLng, lat, lng, avgSpeed);

  return {
    ambulance: best.ambulance,
    driver: best.driver,
    distanceKm: route.distanceKm ?? best.distanceKm,
    etaMinutes: route.etaMinutes ?? best.etaMinutes,
    routeCoordinates: route.routeCoordinates,
    routeSource: route.source,
    alternativesCount: ranked.length - 1,
  };
};

module.exports = {
  findRankedAvailableAmbulances,
  findNearestHospital,
  matchNearestAmbulance,
};
