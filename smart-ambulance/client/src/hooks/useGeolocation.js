import { useState, useCallback } from 'react';

const DEFAULT_COORDS = { lat: 28.6139, lng: 77.209 };

export const useGeolocation = (initialCoords = DEFAULT_COORDS) => {
  const [location, setLocation] = useState({
    lat: initialCoords.lat,
    lng: initialCoords.lng,
    address: 'Connaught Place / Central Zone, New Delhi',
    source: 'default',
  });
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');

  const detectLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoError('Browser geolocation is not supported. Click on the map to pick a location.');
      return;
    }

    setLocating(true);
    setGeoError('');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        setLocation({
          lat,
          lng,
          address: `GPS Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
          source: 'gps',
        });
        setLocating(false);
      },
      (err) => {
        setGeoError(
          err.message ||
            'Unable to fetch GPS automatically. Please select pickup coordinates on the map.'
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 }
    );
  }, []);

  const setManualLocation = useCallback((lat, lng, address) => {
    setGeoError('');
    setLocation({
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      address: address || `Pinned Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      source: 'manual',
    });
  }, []);

  return {
    location,
    locating,
    geoError,
    detectLocation,
    setManualLocation,
  };
};
