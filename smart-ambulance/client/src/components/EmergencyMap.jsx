import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

const createDivIcon = (html, size = [36, 36]) =>
  L.divIcon({
    className: 'custom-map-marker',
    html,
    iconSize: size,
    iconAnchor: [size[0] / 2, size[1] / 2],
    popupAnchor: [0, -size[1] / 2],
  });

const patientIcon = (isCritical = false) =>
  createDivIcon(
    `<div style="width:34px;height:34px;border-radius:9999px;background:${
      isCritical ? '#dc2626' : '#ef4444'
    };border:3px solid #ffffff;box-shadow:0 0 14px rgba(239,68,68,0.85);display:flex;align-items:center;justify-content:center;color:white;font-weight:800;font-size:11px;">SOS</div>`,
    [34, 34]
  );

const ambulanceIcon = (status = 'Available') => {
  const isAvailable = status === 'Available';
  const color = isAvailable ? '#10b981' : '#38bdf8';
  return createDivIcon(
    `<div style="width:32px;height:32px;border-radius:10px;background:${color};border:2px solid #0b1426;box-shadow:0 2px 10px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;color:#060c1a;font-weight:800;font-size:13px;">🚑</div>`,
    [32, 32]
  );
};

const hospitalIcon = () =>
  createDivIcon(
    `<div style="width:30px;height:30px;border-radius:8px;background:#ffffff;border:2px solid #0284c7;box-shadow:0 2px 10px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;color:#dc2626;font-weight:900;font-size:15px;">H</div>`,
    [30, 30]
  );

/**
 * Reusable Leaflet Map for Patient, Driver, and Dispatcher views.
 */
const EmergencyMap = ({
  center = [28.6139, 77.209],
  zoom = 12,
  pickupLocation = null,
  ambulances = [],
  hospitals = [],
  emergencies = [],
  routeCoordinates = [],
  selectable = false,
  onSelectLocation = null,
  heightClass = 'h-80 md:h-96',
}) => {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    layerGroupRef.current = layerGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;

    const handleClick = (e) => {
      if (selectable && onSelectLocation) {
        onSelectLocation(e.latlng.lat, e.latlng.lng);
      }
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [selectable, onSelectLocation]);

  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();
    const boundsPoints = [];

    // 1. Single pickup location (Patient / Driver active view)
    if (pickupLocation && pickupLocation.lat && pickupLocation.lng) {
      const marker = L.marker([pickupLocation.lat, pickupLocation.lng], {
        icon: patientIcon(false),
      }).bindPopup(
        `<div style="font-size:12px;"><strong>Pickup Location</strong><br/>${
          pickupLocation.address || 'Patient Pin'
        }</div>`
      );
      marker.addTo(layerGroup);
      boundsPoints.push([pickupLocation.lat, pickupLocation.lng]);
    }

    // 2. Multiple active emergencies (Dispatcher live map)
    emergencies.forEach((em) => {
      if (em.pickupLocation?.lat && em.pickupLocation?.lng) {
        const isCritical = em.priority === 'Critical' || em.patientCondition === 'Critical';
        const marker = L.marker([em.pickupLocation.lat, em.pickupLocation.lng], {
          icon: patientIcon(isCritical),
        }).bindPopup(
          `<div style="font-size:12px;">
            <strong>${em.patientName}</strong> (${em.patientCondition})<br/>
            Status: <b>${em.requestStatus}</b><br/>
            Priority: <b>${em.priority}</b><br/>
            ${em.pickupLocation.address || ''}
          </div>`
        );
        marker.addTo(layerGroup);
        boundsPoints.push([em.pickupLocation.lat, em.pickupLocation.lng]);

        if (Array.isArray(em.routeCoordinates) && em.routeCoordinates.length > 1) {
          L.polyline(em.routeCoordinates, {
            color: isCritical ? '#ef4444' : '#38bdf8',
            weight: 4,
            opacity: 0.85,
            dashArray: em.requestStatus === 'Pending' ? '6, 8' : null,
          }).addTo(layerGroup);
        }
      }
    });

    // 3. Ambulances
    ambulances.forEach((amb) => {
      const lat = amb.currentLocation?.lat;
      const lng = amb.currentLocation?.lng;
      if (typeof lat === 'number' && typeof lng === 'number') {
        const driverName =
          amb.driver?.name || amb.driverId?.userId?.name || 'Assigned Driver';
        const marker = L.marker([lat, lng], {
          icon: ambulanceIcon(amb.availabilityStatus),
        }).bindPopup(
          `<div style="font-size:12px;">
            <strong>${amb.ambulanceNumber}</strong><br/>
            Type: ${amb.vehicleType}<br/>
            Driver: ${driverName}<br/>
            Status: <b>${amb.availabilityStatus}</b>
            ${amb.distanceKm !== undefined ? `<br/>Distance: ${amb.distanceKm} km` : ''}
          </div>`
        );
        marker.addTo(layerGroup);
        boundsPoints.push([lat, lng]);
      }
    });

    // 4. Hospitals
    hospitals.forEach((hosp) => {
      const lat = hosp.location?.lat;
      const lng = hosp.location?.lng;
      if (typeof lat === 'number' && typeof lng === 'number') {
        const marker = L.marker([lat, lng], {
          icon: hospitalIcon(),
        }).bindPopup(
          `<div style="font-size:12px;">
            <strong>${hosp.hospitalName}</strong><br/>
            ${hosp.address}<br/>
            Emergency Beds: <b>${hosp.emergencyBedsAvailable}</b><br/>
            Tel: ${hosp.contactNumber}
          </div>`
        );
        marker.addTo(layerGroup);
        boundsPoints.push([lat, lng]);
      }
    });

    // 5. Focused route polyline
    if (Array.isArray(routeCoordinates) && routeCoordinates.length > 1) {
      L.polyline(routeCoordinates, {
        color: '#38bdf8',
        weight: 5,
        opacity: 0.9,
      }).addTo(layerGroup);
      routeCoordinates.forEach((pt) => boundsPoints.push(pt));
    }

    if (boundsPoints.length > 1) {
      map.fitBounds(boundsPoints, { padding: [36, 36], maxZoom: 14 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 13);
    }
  }, [pickupLocation, ambulances, hospitals, emergencies, routeCoordinates]);

  return (
    <div className="relative rounded-xl overflow-hidden border border-navy-700/80 shadow-lg">
      <div ref={containerRef} className={`w-full ${heightClass} z-0`} />
      {selectable && (
        <div className="absolute top-3 right-3 z-[400] bg-navy-900/90 backdrop-blur px-3 py-1.5 rounded-lg border border-sky-400/40 text-xs text-sky-200 shadow">
          Click anywhere on map to set pickup pin
        </div>
      )}
      <div className="bg-navy-900/95 border-t border-navy-800 px-3 py-2 flex flex-wrap items-center gap-4 text-xs text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-red-500 border border-white inline-block" />
          Patient / SOS
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-emerald-500 inline-block" />
          Available Ambulance
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-sky-400 inline-block" />
          Active Dispatch / Route
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 h-4 rounded bg-white text-red-600 font-bold text-[10px] inline-flex items-center justify-center border border-sky-500">
            H
          </span>
          Hospital
        </span>
      </div>
    </div>
  );
};

export default EmergencyMap;
