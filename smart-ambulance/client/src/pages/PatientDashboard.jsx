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
          <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/40 text-red-200 text-sm flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} className="text-xs underline">
              Dismiss
            </button>
          </div>
        )}
        {banner && (
          <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-sm flex items-center justify-between">
            <span>{banner}</span>
            <button type="button" onClick={() => setBanner('')} className="text-xs underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Prominent SOS Hero Card */}
        <div className="bg-gradient-to-r from-navy-900 via-navy-900 to-red-950/40 border border-red-500/30 rounded-2xl p-6 flex flex-col md:flex-row items-center justify-between gap-6 shadow-xl">
          <div className="space-y-2 text-center md:text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-500/20 text-red-300 text-xs font-semibold">
              <AlertTriangle className="w-3.5 h-3.5" />
              Emergency Medical Response
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
              Need an Ambulance Immediately?
            </h2>
            <p className="text-sm text-slate-300 max-w-2xl">
              Press the SOS button to auto-detect your GPS coordinates, match the nearest
              available ambulance, and alert the central dispatch command in real time.
            </p>
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-1 text-xs text-sky-300">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-red-400" />
                Current Pin: {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
              </span>
              <button
                type="button"
                onClick={detectLocation}
                disabled={locating}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-navy-800 hover:bg-navy-700 border border-navy-700 text-sky-300 transition"
              >
                <Navigation className="w-3 h-3" />
                {locating ? 'Detecting GPS...' : 'Detect My GPS'}
              </button>
            </div>
            {geoError && <p className="text-xs text-amber-300">{geoError}</p>}
          </div>

          <button
            type="button"
            onClick={() => {
              detectLocation();
              setShowSosModal(true);
            }}
            className="sos-pulse shrink-0 w-40 h-40 rounded-full bg-gradient-to-br from-red-500 to-red-700 hover:from-red-400 hover:to-red-600 border-4 border-white/80 flex flex-col items-center justify-center text-white shadow-2xl transition transform hover:scale-105"
          >
            <AlertTriangle className="w-10 h-10 mb-1" />
            <span className="text-2xl font-black tracking-wider">SOS</span>
            <span className="text-[11px] font-semibold uppercase tracking-wide opacity-90">
              Request Rescue
            </span>
          </button>
        </div>

        {/* Active Emergency Live Tracking Panel */}
        {activeEmergency && (
          <div className="bg-navy-900 border border-sky-500/40 rounded-2xl p-5 sm:p-6 shadow-xl space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="text-lg font-bold text-white">Active Rescue Tracking</h3>
                  <StatusBadge label={activeEmergency.requestStatus} />
                  <StatusBadge label={activeEmergency.priority} />
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Request ID: {activeEmergency._id} • Submitted{' '}
                  {new Date(activeEmergency.createdAt).toLocaleTimeString()}
                </p>
              </div>
              {['Pending', 'Assigned'].includes(activeEmergency.requestStatus) && (
                <button
                  type="button"
                  onClick={() => handleCancelEmergency(activeEmergency._id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-200 text-xs font-semibold transition"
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
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : done
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                        : 'bg-navy-950 border-navy-800 text-slate-500'
                    }`}
                  >
                    {step}
                  </div>
                );
              })}
            </div>

            {/* Assigned Ambulance / ETA / Hospital Details */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-navy-950 border border-navy-800 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
                  <Truck className="w-4 h-4" /> Assigned Ambulance
                </div>
                {activeEmergency.assignedAmbulance ? (
                  <>
                    <div className="text-base font-bold text-white">
                      {activeEmergency.assignedAmbulance.ambulanceNumber}
                    </div>
                    <div className="text-xs text-slate-300">
                      {activeEmergency.assignedAmbulance.vehicleType}
                    </div>
                    <div className="text-xs text-slate-400">
                      Driver:{' '}
                      <span className="text-white font-medium">
                        {activeEmergency.assignedDriver?.userId?.name || 'Assigned'}
                      </span>{' '}
                      ({activeEmergency.assignedDriver?.userId?.phone || 'N/A'})
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-amber-300">
                    Waiting for nearest ambulance match or manual dispatcher assignment...
                  </p>
                )}
              </div>

              <div className="p-4 rounded-xl bg-navy-950 border border-navy-800 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <Clock className="w-4 h-4" /> Live ETA & Distance
                </div>
                <div className="text-2xl font-extrabold text-white">
                  {activeEmergency.estimatedEtaMinutes
                    ? `${activeEmergency.estimatedEtaMinutes} min`
                    : 'Calculating...'}
                </div>
                <div className="text-xs text-slate-400">
                  Distance:{' '}
                  {activeEmergency.estimatedDistanceKm !== null &&
                  activeEmergency.estimatedDistanceKm !== undefined
                    ? `${activeEmergency.estimatedDistanceKm} km`
                    : '—'}{' '}
                  ({activeEmergency.routeSource || 'Haversine'})
                </div>
                <div className="text-xs text-slate-400">
                  Acceptance:{' '}
                  <span
                    className={
                      activeEmergency.driverAccepted ? 'text-emerald-300' : 'text-amber-300'
                    }
                  >
                    {activeEmergency.driverAccepted
                      ? 'Confirmed by Driver'
                      : 'Awaiting Driver Response'}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-navy-950 border border-navy-800 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-red-300">
                  <HospitalIcon className="w-4 h-4" /> Destination Hospital
                </div>
                {activeEmergency.destinationHospital ? (
                  <>
                    <div className="text-sm font-bold text-white">
                      {activeEmergency.destinationHospital.hospitalName}
                    </div>
                    <div className="text-xs text-slate-400">
                      {activeEmergency.destinationHospital.address}
                    </div>
                    <div className="text-xs text-sky-300 inline-flex items-center gap-1">
                      <Phone className="w-3 h-3" />{' '}
                      {activeEmergency.destinationHospital.contactNumber}
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-400">Nearest hospital pending</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Map + Emergency Form / Nearby Ambulances Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Live Map + Nearby Ambulances */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-navy-900 border border-navy-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-white text-base">
                  {activeEmergency
                    ? 'Live Ambulance & Route Map'
                    : 'Nearby Available Ambulances Map'}
                </h3>
                <button
                  type="button"
                  onClick={fetchNearby}
                  className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300"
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
            <div className="bg-navy-900 border border-navy-800 rounded-2xl p-4 space-y-3">
              <h3 className="font-bold text-white text-sm">
                Nearby Available Ambulances ({nearbyAmbulances.length})
              </h3>
              {nearbyAmbulances.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No idle ambulances currently available within range. Dispatcher will assign
                  manually if an SOS is raised.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {nearbyAmbulances.map((amb) => (
                    <div
                      key={amb._id}
                      className="p-3.5 rounded-xl bg-navy-950 border border-navy-800 flex flex-col justify-between gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-white text-sm">
                            {amb.ambulanceNumber}
                          </div>
                          <div className="text-xs text-sky-300">{amb.vehicleType}</div>
                        </div>
                        <StatusBadge label="Available" />
                      </div>
                      <div className="text-xs text-slate-300 flex items-center justify-between pt-1 border-t border-navy-800">
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                          {amb.driver?.name}
                        </span>
                        <span className="font-semibold text-emerald-300">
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
            <div className="bg-navy-900 border border-navy-800 rounded-2xl p-5 sm:p-6 space-y-4">
              <h3 className="font-bold text-white text-lg">Submit Emergency Request</h3>
              <p className="text-xs text-slate-400">
                Click on the map to adjust your pickup pin or use Detect My GPS.
              </p>

              <form onSubmit={handleSubmitEmergency} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Patient Name *
                    </label>
                    <input
                      required
                      value={form.patientName}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, patientName: e.target.value }))
                      }
                      className="w-full bg-navy-950 border border-navy-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Contact Number *
                    </label>
                    <input
                      required
                      value={form.contactNumber}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, contactNumber: e.target.value }))
                      }
                      className="w-full bg-navy-950 border border-navy-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Pickup Location Address *
                  </label>
                  <div className="flex gap-2">
                    <input
                      required
                      value={customAddress}
                      onChange={(e) => setCustomAddress(e.target.value)}
                      className="flex-1 bg-navy-950 border border-navy-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="button"
                      onClick={detectLocation}
                      className="px-3 py-2 rounded-xl bg-navy-800 hover:bg-navy-700 border border-navy-700 text-xs font-semibold text-sky-300"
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
                      className="bg-navy-950 border border-navy-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-300"
                    />
                    <input
                      type="number"
                      step="any"
                      value={location.lng}
                      onChange={(e) =>
                        setManualLocation(location.lat, Number(e.target.value), customAddress)
                      }
                      placeholder="Longitude"
                      className="bg-navy-950 border border-navy-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-300"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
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
                            ? 'bg-red-600/25 border-red-500 text-white'
                            : 'bg-navy-950 border-navy-800 text-slate-300 hover:border-navy-700'
                        }`}
                      >
                        {cond}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Preferred Hospital (Optional — auto-selects nearest if blank)
                  </label>
                  <select
                    value={form.destinationHospitalId}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, destinationHospitalId: e.target.value }))
                    }
                    className="w-full bg-navy-950 border border-navy-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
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
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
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
                    className="w-full bg-navy-950 border border-navy-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold text-sm shadow-lg shadow-red-900/40 transition"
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
        <div className="bg-navy-900 border border-navy-800 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <FileText className="w-4 h-4 text-sky-400" />
            <h3 className="font-bold text-white text-base">
              Previous & Current Emergency Requests
            </h3>
          </div>
          {loading ? (
            <p className="text-sm text-slate-400">Loading emergency history...</p>
          ) : myRequests.length === 0 ? (
            <p className="text-sm text-slate-400">No emergency requests submitted yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 border-b border-navy-800">
                  <tr>
                    <th className="py-2.5 pr-4">Date & Time</th>
                    <th className="py-2.5 pr-4">Patient</th>
                    <th className="py-2.5 pr-4">Condition</th>
                    <th className="py-2.5 pr-4">Pickup</th>
                    <th className="py-2.5 pr-4">Ambulance</th>
                    <th className="py-2.5 pr-4">Hospital</th>
                    <th className="py-2.5 pr-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-800/70">
                  {myRequests.map((req) => (
                    <tr
                      key={req._id}
                      onClick={() => setActiveEmergency(req)}
                      className="hover:bg-navy-800/40 cursor-pointer transition"
                    >
                      <td className="py-3 pr-4 text-slate-300 whitespace-nowrap">
                        {new Date(req.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 pr-4 font-semibold text-white">
                        {req.patientName}
                      </td>
                      <td className="py-3 pr-4">
                        <StatusBadge label={req.patientCondition} />
                      </td>
                      <td className="py-3 pr-4 text-slate-300 max-w-xs truncate">
                        {req.pickupLocation?.address}
                      </td>
                      <td className="py-3 pr-4 text-sky-300">
                        {req.assignedAmbulance?.ambulanceNumber || 'Pending'}
                      </td>
                      <td className="py-3 pr-4 text-slate-300">
                        {req.destinationHospital?.hospitalName || '—'}
                      </td>
                      <td className="py-3 pr-4">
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
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-navy-900 border border-red-500/50 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="text-lg font-bold text-white">Quick SOS Emergency Dispatch</h3>
            </div>
            <p className="text-xs text-slate-300">
              Confirm critical details below to immediately dispatch the nearest ambulance
              to ({location.lat.toFixed(4)}, {location.lng.toFixed(4)}).
            </p>
            <form onSubmit={handleSubmitEmergency} className="space-y-3">
              <select
                value={form.patientCondition}
                onChange={(e) =>
                  setForm((p) => ({ ...p, patientCondition: e.target.value }))
                }
                className="w-full bg-navy-950 border border-navy-700 rounded-xl px-3 py-2 text-sm text-white"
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
                className="w-full bg-navy-950 border border-navy-700 rounded-xl px-3 py-2 text-sm text-white"
              />
              <div className="flex gap-2 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setShowSosModal(false)}
                  className="px-4 py-2 rounded-xl bg-navy-800 text-slate-300 text-xs font-semibold"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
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
