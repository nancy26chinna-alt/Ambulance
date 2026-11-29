import React, { useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  MapPin,
  Navigation,
  Phone,
  Clock,
  Truck,
  UserCheck,
  Hospital as HospitalIcon,
  CheckCircle2,
  XCircle,
  RefreshCw,
  FileText,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import EmergencyMap from '../components/EmergencyMap';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useGeolocation } from '../hooks/useGeolocation';
import api from '../services/api';

const CONDITIONS = ['Critical', 'Serious', 'Moderate', 'General Emergency'];

const WORKFLOW_STEPS = [
  'Pending',
  'Assigned',
  'On the Way',
  'Arrived at Pickup',
  'Patient Picked Up',
  'Reached Hospital',
  'Completed',
];

const PatientDashboard = () => {
  const { user } = useAuth();
  const { socket } = useSocket();
  const { location, locating, geoError, detectLocation, setManualLocation } =
    useGeolocation();

  const [form, setForm] = useState({
    patientName: user?.name || '',
    contactNumber: user?.phone || '',
    patientCondition: 'Critical',
    emergencyDescription: '',
    destinationHospitalId: '',
  });
  const [customAddress, setCustomAddress] = useState(location.address);
  const [showSosModal, setShowSosModal] = useState(false);

  const [nearbyAmbulances, setNearbyAmbulances] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [myRequests, setMyRequests] = useState([]);
  const [activeEmergency, setActiveEmergency] = useState(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');

  useEffect(() => {
    setCustomAddress(location.address);
  }, [location.address]);

  const fetchData = useCallback(async () => {
    try {
      const [reqRes, hospRes] = await Promise.all([
        api.get('/emergencies/my-requests'),
        api.get('/hospitals'),
      ]);
      const list = reqRes.data.emergencies || [];
      setMyRequests(list);
      setHospitals(hospRes.data.hospitals || []);

      const currentActive = list.find(
        (r) => !['Completed', 'Cancelled'].includes(r.requestStatus)
      );
      setActiveEmergency(currentActive || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchNearby = useCallback(async () => {
    try {
      const { data } = await api.get(
        `/ambulances/nearby?lat=${location.lat}&lng=${location.lng}&condition=${encodeURIComponent(
          form.patientCondition
        )}`
      );
      setNearbyAmbulances(data.ambulances || []);
    } catch {
      // ignore transient error
    }
  }, [location.lat, location.lng, form.patientCondition]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    fetchNearby();
  }, [fetchNearby]);

  useEffect(() => {
    if (!socket) return undefined;

    if (activeEmergency?._id) {
      socket.emit('emergency:join', activeEmergency._id);
    }

    const handleEmergencyUpdate = ({ emergency }) => {
      if (!emergency) return;
      setMyRequests((prev) => {
        const exists = prev.some((e) => e._id === emergency._id);
        if (exists) {
          return prev.map((e) => (e._id === emergency._id ? emergency : e));
        }
        return [emergency, ...prev];
      });

      if (!['Completed', 'Cancelled'].includes(emergency.requestStatus)) {
        setActiveEmergency(emergency);
      } else if (activeEmergency?._id === emergency._id) {
        setActiveEmergency(emergency);
      }
      fetchNearby();
    };

    socket.on('emergency:new', handleEmergencyUpdate);
    socket.on('emergency:updated', handleEmergencyUpdate);
    socket.on('ambulance:location', handleEmergencyUpdate);

    return () => {
      socket.off('emergency:new', handleEmergencyUpdate);
      socket.off('emergency:updated', handleEmergencyUpdate);
      socket.off('ambulance:location', handleEmergencyUpdate);
    };
  }, [socket, activeEmergency?._id, fetchNearby]);

  const handleSubmitEmergency = async (e) => {
    e.preventDefault();
    setError('');
    setBanner('');
    setSubmitting(true);
    try {
      const { data } = await api.post('/emergencies', {
        patientName: form.patientName,
        contactNumber: form.contactNumber,
        patientCondition: form.patientCondition,
        emergencyDescription:
          form.emergencyDescription || `${form.patientCondition} medical assistance needed`,
        destinationHospitalId: form.destinationHospitalId || undefined,
        pickupLocation: {
          lat: location.lat,
          lng: location.lng,
          address: customAddress || location.address,
        },
      });
      setActiveEmergency(data.emergency);
      setMyRequests((prev) => [data.emergency, ...prev]);
      setBanner(data.message);
      setShowSosModal(false);
      setForm((prev) => ({ ...prev, emergencyDescription: '' }));
      fetchNearby();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelEmergency = async (id) => {
    try {
      const { data } = await api.put(`/emergencies/${id}/cancel`);
      setActiveEmergency(null);
      setMyRequests((prev) => prev.map((e) => (e._id === id ? data.emergency : e)));
      setBanner('Emergency request cancelled.');
      fetchNearby();
    } catch (err) {
      setError(err.message);
    }
  };

  const activeMapAmbulances = activeEmergency?.assignedAmbulance
    ? [activeEmergency.assignedAmbulance]
    : nearbyAmbulances;

  const activeStepIndex = activeEmergency
    ? WORKFLOW_STEPS.indexOf(activeEmergency.requestStatus)
    : -1;

  return (
    <DashboardLayout
      title="Patient Emergency Portal"
      subtitle="Instant SOS Dispatch, Nearby Ambulances & Live GPS Tracking"
    >
      <div className="space-y-6">
        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} className="text-xs font-semibold underline">
              Dismiss
            </button>
          </div>
        )}
        {banner && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between">
            <span>{banner}</span>
            <button type="button" onClick={() => setBanner('')} className="text-xs font-semibold underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Prominent SOS Hero Card */}
        <div className="bg-gradient-to-r from-white via-blue-50/60 to-red-50 border border-red-200 rounded-2xl p-6 flex flex-col md:flex-row items-center justify-between gap-6 shadow-md">
          <div className="space-y-2 text-center md:text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-100 text-red-700 text-xs font-semibold">
              <AlertTriangle className="w-3.5 h-3.5" />
              Emergency Medical Response
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Need an Ambulance Immediately?
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Press the SOS button to auto-detect your GPS coordinates, match the nearest
              available ambulance, and alert the central dispatch command in real time.
            </p>
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-1 text-xs text-blue-700 font-medium">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-red-600" />
                Current Pin: {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
              </span>
              <button
                type="button"
                onClick={detectLocation}
                disabled={locating}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-blue-50 border border-blue-200 text-blue-700 font-semibold transition shadow-sm"
              >
                <Navigation className="w-3 h-3" />
                {locating ? 'Detecting GPS...' : 'Detect My GPS'}
              </button>
            </div>
            {geoError && <p className="text-xs text-amber-700 font-medium">{geoError}</p>}
          </div>

          <button
            type="button"
            onClick={() => {
              detectLocation();
              setShowSosModal(true);
            }}
            className="sos-pulse shrink-0 w-40 h-40 rounded-full bg-gradient-to-br from-red-500 to-red-700 hover:from-red-600 hover:to-red-800 border-4 border-white flex flex-col items-center justify-center text-white shadow-2xl transition transform hover:scale-105"
          >
            <AlertTriangle className="w-10 h-10 mb-1" />
            <span className="text-2xl font-black tracking-wider">SOS</span>
            <span className="text-[11px] font-semibold uppercase tracking-wide opacity-95">
              Request Rescue
            </span>
          </button>
        </div>

        {/* Active Emergency Live Tracking Panel */}
        {activeEmergency && (
          <div className="bg-white border border-blue-200 rounded-2xl p-5 sm:p-6 shadow-md space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="text-lg font-bold text-slate-900">Active Rescue Tracking</h3>
                  <StatusBadge label={activeEmergency.requestStatus} />
                  <StatusBadge label={activeEmergency.priority} />
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Request ID: {activeEmergency._id} • Submitted{' '}
                  {new Date(activeEmergency.createdAt).toLocaleTimeString()}
                </p>
              </div>
              {['Pending', 'Assigned'].includes(activeEmergency.requestStatus) && (
                <button
                  type="button"
                  onClick={() => handleCancelEmergency(activeEmergency._id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-semibold transition"
                >
                  <XCircle className="w-4 h-4" /> Cancel Request
                </button>
              )}
            </div>

            {/* Stepper */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {WORKFLOW_STEPS.map((step, idx) => {
                const done = activeStepIndex >= idx;
                const current = activeStepIndex === idx;
                return (
                  <div
                    key={step}
                    className={`px-2.5 py-2 rounded-xl border text-center text-[11px] font-semibold transition ${
                      current
                        ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                        : done
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    {step}
                  </div>
                );
              })}
            </div>

            {/* Assigned Ambulance / ETA / Hospital Details */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-100 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
                  <Truck className="w-4 h-4" /> Assigned Ambulance
                </div>
                {activeEmergency.assignedAmbulance ? (
                  <>
                    <div className="text-base font-bold text-slate-900">
                      {activeEmergency.assignedAmbulance.ambulanceNumber}
                    </div>
                    <div className="text-xs text-slate-600">
                      {activeEmergency.assignedAmbulance.vehicleType}
                    </div>
                    <div className="text-xs text-slate-600">
                      Driver:{' '}
                      <span className="text-slate-900 font-semibold">
                        {activeEmergency.assignedDriver?.userId?.name || 'Assigned'}
                      </span>{' '}
                      ({activeEmergency.assignedDriver?.userId?.phone || 'N/A'})
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-amber-700 font-medium">
                    Waiting for nearest ambulance match or manual dispatcher assignment...
                  </p>
                )}
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
                  <Clock className="w-4 h-4" /> Live ETA & Distance
                </div>
                <div className="text-2xl font-extrabold text-slate-900">
                  {activeEmergency.estimatedEtaMinutes
                    ? `${activeEmergency.estimatedEtaMinutes} min`
                    : 'Calculating...'}
                </div>
                <div className="text-xs text-slate-600">
                  Distance:{' '}
                  {activeEmergency.estimatedDistanceKm !== null &&
                  activeEmergency.estimatedDistanceKm !== undefined
                    ? `${activeEmergency.estimatedDistanceKm} km`
                    : '—'}{' '}
                  ({activeEmergency.routeSource || 'Haversine'})
                </div>
                <div className="text-xs text-slate-600">
                  Acceptance:{' '}
                  <span
                    className={`font-semibold ${
                      activeEmergency.driverAccepted ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {activeEmergency.driverAccepted
                      ? 'Confirmed by Driver'
                      : 'Awaiting Driver Response'}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-red-50/50 border border-red-100 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-red-700">
                  <HospitalIcon className="w-4 h-4" /> Destination Hospital
                </div>
                {activeEmergency.destinationHospital ? (
                  <>
                    <div className="text-sm font-bold text-slate-900">
                      {activeEmergency.destinationHospital.hospitalName}
                    </div>
                    <div className="text-xs text-slate-600">
                      {activeEmergency.destinationHospital.address}
                    </div>
                    <div className="text-xs text-blue-700 font-semibold inline-flex items-center gap-1">
                      <Phone className="w-3 h-3" />{' '}
                      {activeEmergency.destinationHospital.contactNumber}
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-500">Nearest hospital pending</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Map + Emergency Form / Nearby Ambulances Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Live Map + Nearby Ambulances */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-900 text-base">
                  {activeEmergency
                    ? 'Live Ambulance & Route Map'
                    : 'Nearby Available Ambulances Map'}
                </h3>
                <button
                  type="button"
                  onClick={fetchNearby}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh Nearby
                </button>
              </div>
              <EmergencyMap
                pickupLocation={
                  activeEmergency?.pickupLocation || {
                    lat: location.lat,
                    lng: location.lng,
                    address: customAddress,
                  }
                }
                ambulances={activeMapAmbulances}
                hospitals={hospitals}
                routeCoordinates={activeEmergency?.routeCoordinates || []}
                selectable={!activeEmergency}
                onSelectLocation={(lat, lng) => setManualLocation(lat, lng)}
                heightClass="h-80 sm:h-96"
              />
            </div>

            {/* Nearby Available Ambulances List */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-sm">
              <h3 className="font-bold text-slate-900 text-sm">
                Nearby Available Ambulances ({nearbyAmbulances.length})
              </h3>
              {nearbyAmbulances.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No idle ambulances currently available within range. Dispatcher will assign
                  manually if an SOS is raised.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {nearbyAmbulances.map((amb) => (
                    <div
                      key={amb._id}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900 text-sm">
                            {amb.ambulanceNumber}
                          </div>
                          <div className="text-xs font-medium text-blue-600">
                            {amb.vehicleType}
                          </div>
                        </div>
                        <StatusBadge label="Available" />
                      </div>
                      <div className="text-xs text-slate-600 flex items-center justify-between pt-1.5 border-t border-slate-200">
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                          {amb.driver?.name}
                        </span>
                        <span className="font-semibold text-blue-700">
                          {amb.distanceKm} km • ~{amb.etaMinutes}m
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: SOS Request Form */}
          <div className="lg:col-span-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-sm">
              <h3 className="font-bold text-slate-900 text-lg">Submit Emergency Request</h3>
              <p className="text-xs text-slate-500">
                Click on the map to adjust your pickup pin or use Detect My GPS.
              </p>

              <form onSubmit={handleSubmitEmergency} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Patient Name *
                    </label>
                    <input
                      required
                      value={form.patientName}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, patientName: e.target.value }))
                      }
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Contact Number *
                    </label>
                    <input
                      required
                      value={form.contactNumber}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, contactNumber: e.target.value }))
                      }
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pickup Location Address *
                  </label>
                  <div className="flex gap-2">
                    <input
                      required
                      value={customAddress}
                      onChange={(e) => setCustomAddress(e.target.value)}
                      className="flex-1 bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={detectLocation}
                      className="px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-xs font-semibold text-blue-700"
                    >
                      GPS
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    <input
                      type="number"
                      step="any"
                      value={location.lat}
                      onChange={(e) =>
                        setManualLocation(Number(e.target.value), location.lng, customAddress)
                      }
                      placeholder="Latitude"
                      className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-700"
                    />
                    <input
                      type="number"
                      step="any"
                      value={location.lng}
                      onChange={(e) =>
                        setManualLocation(location.lat, Number(e.target.value), customAddress)
                      }
                      placeholder="Longitude"
                      className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-700"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Patient Medical Condition *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {CONDITIONS.map((cond) => (
                      <button
                        key={cond}
                        type="button"
                        onClick={() =>
                          setForm((p) => ({ ...p, patientCondition: cond }))
                        }
                        className={`px-3 py-2 rounded-xl text-xs font-semibold border transition text-left ${
                          form.patientCondition === cond
                            ? 'bg-red-600 border-red-600 text-white shadow-sm'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300 hover:bg-blue-50/40'
                        }`}
                      >
                        {cond}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Preferred Hospital (Optional — auto-selects nearest if blank)
                  </label>
                  <select
                    value={form.destinationHospitalId}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, destinationHospitalId: e.target.value }))
                    }
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                  >
                    <option value="">Auto-Select Nearest Hospital</option>
                    {hospitals.map((h) => (
                      <option key={h._id} value={h._id}>
                        {h.hospitalName} ({h.emergencyBedsAvailable} beds)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Emergency Description *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={form.emergencyDescription}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, emergencyDescription: e.target.value }))
                    }
                    placeholder="Describe symptoms, accident details, landmarks, floor/gate..."
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold text-sm shadow-md shadow-red-600/25 transition"
                >
                  {submitting
                    ? 'Dispatching Nearest Ambulance...'
                    : 'Submit SOS Ambulance Request'}
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* Previous Emergency Requests */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <FileText className="w-4 h-4 text-blue-600" />
            <h3 className="font-bold text-slate-900 text-base">
              Previous & Current Emergency Requests
            </h3>
          </div>
          {loading ? (
            <p className="text-sm text-slate-500">Loading emergency history...</p>
          ) : myRequests.length === 0 ? (
            <p className="text-sm text-slate-500">No emergency requests submitted yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-200 bg-slate-50">
                  <tr>
                    <th className="py-2.5 px-3">Date & Time</th>
                    <th className="py-2.5 px-3">Patient</th>
                    <th className="py-2.5 px-3">Condition</th>
                    <th className="py-2.5 px-3">Pickup</th>
                    <th className="py-2.5 px-3">Ambulance</th>
                    <th className="py-2.5 px-3">Hospital</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {myRequests.map((req) => (
                    <tr
                      key={req._id}
                      onClick={() => setActiveEmergency(req)}
                      className="hover:bg-blue-50/50 cursor-pointer transition"
                    >
                      <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                        {new Date(req.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-900">
                        {req.patientName}
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge label={req.patientCondition} />
                      </td>
                      <td className="py-3 px-3 text-slate-600 max-w-xs truncate">
                        {req.pickupLocation?.address}
                      </td>
                      <td className="py-3 px-3 font-semibold text-blue-600">
                        {req.assignedAmbulance?.ambulanceNumber || 'Pending'}
                      </td>
                      <td className="py-3 px-3 text-slate-600">
                        {req.destinationHospital?.hospitalName || '—'}
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge label={req.requestStatus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Quick SOS Confirmation Modal */}
      {showSosModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-red-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 text-red-600">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="text-lg font-bold text-slate-900">Quick SOS Emergency Dispatch</h3>
            </div>
            <p className="text-xs text-slate-600">
              Confirm critical details below to immediately dispatch the nearest ambulance
              to ({location.lat.toFixed(4)}, {location.lng.toFixed(4)}).
            </p>
            <form onSubmit={handleSubmitEmergency} className="space-y-3">
              <select
                value={form.patientCondition}
                onChange={(e) =>
                  setForm((p) => ({ ...p, patientCondition: e.target.value }))
                }
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900"
              >
                {CONDITIONS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <textarea
                rows={2}
                required
                value={form.emergencyDescription}
                onChange={(e) =>
                  setForm((p) => ({ ...p, emergencyDescription: e.target.value }))
                }
                placeholder="Brief emergency details (e.g., Chest pain, road accident)..."
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900"
              />
              <div className="flex gap-2 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setShowSosModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {submitting ? 'Dispatching...' : 'Confirm & Send SOS'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default PatientDashboard;
