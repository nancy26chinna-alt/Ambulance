const EARTH_RADIUS_KM = 6371;

const toRadians = (deg) => (deg * Math.PI) / 180;

/**
 * Calculate great-circle Haversine distance between two coordinates in kilometers.
 */
const calculateDistanceKm = (lat1, lng1, lat2, lng2) => {
  if (
    [lat1, lng1, lat2, lng2].some((v) => typeof v !== 'number' || Number.isNaN(v))
  ) {
    return null;
  }
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(2));
};

/**
 * Estimate arrival time in minutes based on distance and average urban emergency speed.
 */
const estimateEtaMinutes = (distanceKm, avgSpeedKmph = 38) => {
  if (distanceKm === null || distanceKm === undefined) return null;
  if (distanceKm <= 0.1) return 1;
  const minutes = (distanceKm / avgSpeedKmph) * 60;
  return Math.max(1, Math.round(minutes));
};

/**
 * Derive dispatch priority from medical condition.
 */
const mapConditionToPriority = (condition) => {
  switch (condition) {
    case 'Critical':
      return 'Critical';
    case 'Serious':
      return 'High';
    case 'Moderate':
      return 'Medium';
    default:
      return 'Low';
  }
};

module.exports = {
  calculateDistanceKm,
  estimateEtaMinutes,
  mapConditionToPriority,
};
