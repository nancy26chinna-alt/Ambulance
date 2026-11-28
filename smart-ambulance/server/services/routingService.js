const { calculateDistanceKm, estimateEtaMinutes } = require('../utils/geo');

/**
 * Fetch road route geometry and ETA from OSRM public routing API,
 * falling back cleanly to great-circle Haversine calculation when offline or blocked.
 */
const getRouteBetweenPoints = async (fromLat, fromLng, toLat, toLng, avgSpeedKmph = 38) => {
  const straightDistanceKm = calculateDistanceKm(fromLat, fromLng, toLat, toLng);
  const fallbackEta = estimateEtaMinutes(straightDistanceKm, avgSpeedKmph);
  const fallbackRoute = [
    [fromLat, fromLng],
    [toLat, toLng],
  ];

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);

    const url = `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`;
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (!response.ok) {
      throw new Error(`OSRM returned status ${response.status}`);
    }

    const data = await response.json();
    if (data.code === 'Ok' && data.routes && data.routes.length > 0) {
      const route = data.routes[0];
      const distanceKm = Number((route.distance / 1000).toFixed(2));
      const etaMinutes = Math.max(1, Math.round(route.duration / 60));
      // Convert GeoJSON [lng, lat] coordinates to Leaflet [lat, lng]
      const routeCoordinates = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);

      return {
        distanceKm,
        etaMinutes,
        routeCoordinates,
        source: 'OSRM',
      };
    }
  } catch (err) {
    // Expected in offline/sandboxed runs; fall back cleanly to Haversine
  }

  return {
    distanceKm: straightDistanceKm,
    etaMinutes: fallbackEta,
    routeCoordinates: fallbackRoute,
    source: 'Haversine',
  };
};

module.exports = { getRouteBetweenPoints };
