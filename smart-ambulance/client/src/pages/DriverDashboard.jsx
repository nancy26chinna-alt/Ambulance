import React, { useState, useEffect, useCallback } from 'react';
import {
  Ambulance,
  Navigation,
  MapPin,
  CheckCircle2,
  XCircle,
  Phone,
  ShieldAlert,
  Hospital as HospitalIcon,
  History,
  Compass,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import EmergencyMap from '../components/EmergencyMap';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../services/api';

const STATUS_PROGRESSION = [
  'On the Way',
  'Arrived at Pickup',
  'Patient Picked Up',
  'Reached Hospital',
  'Completed',
];

const DriverDashboard = () => {
  const { user } = useAuth();
  const { socket } = useSocket();

  const [driver, setDriver] = useState(null);
  const [requests, setRequests] = useState([]);
  const [history, setHistory] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [handoverNotes, setHandoverNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const fetchDriverData = useCallback(async () => {
    try {
      const [reqRes, hospRes] = await Promise.all([
        api.get('/driver/requests'),
        api.get('/hospitals'),
      ]);
      setDriver(reqRes.data.driver);
      setRequests(reqRes.data.requests || []);
      setHistory(reqRes.data.history || []);
      setHospitals(hospRes.data.hospitals || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDriverData();
  }, [fetchDriverData]);

  useEffect(() => {
    if (!socket) return undefined;
    const refreshOnEvent = () => {
      fetchDriverData();
    };
    socket.on('emergency:new', refreshOnEvent);
    socket.on('emergency:updated', refreshOnEvent);
    socket.on('notification:new', refreshOnEvent);

    return () => {
      socket.off('emergency:new', refreshOnEvent);
      socket.off('emergency:updated', refreshOnEvent);
      socket.off('notification:new', refreshOnEvent);
    };
  }, [socket, fetchDriverData]);

  const activeMission = requests[0] || null;

  const handleAccept = async (id) => {
    setBusyAction(true);
    setError('');
    try {
      const { data } = await api.put(`/driver/requests/${id}/accept`);
      setNotice(data.message);
      await fetchDriverData();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleDecline = async (id) => {
    setBusyAction(true);
    setError('');
    try {
      const { data } = await api.put(`/driver/requests/${id}/decline`, {
        reason: 'Driver currently unable to respond',
      });
      setNotice(data.message);
      await fetchDriverData();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleStatusUpdate = async (id, status) => {
    setBusyAction(true);
    setError('');
    try {
      const { data } = await api.put(`/driver/requests/${id}/status`, {
        status,
        handoverNotes: status === 'Completed' ? handoverNotes : undefined,
      });
      setNotice(data.message);
      if (status === 'Completed') setHandoverNotes('');
      await fetchDriverData();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const sendLocationUpdate = async (lat, lng, address) => {
    setBusyAction(true);
    setError('');
    try {
      await api.put('/driver/location', { lat, lng, address });
      setNotice(`Live GPS updated (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
      await fetchDriverData();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleBrowserGps = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        sendLocationUpdate(
          pos.coords.latitude,
          pos.coords.longitude,
          'Live Device GPS'
        );
      },
      (err) => setError(err.message),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleMoveTowardTarget = () => {
    if (!driver?.currentLocation || !activeMission) return;
    const currLat = driver.currentLocation.lat;
    const currLng = driver.currentLocation.lng;
    const target =
      activeMission.requestStatus === 'Patient Picked Up' &&
      activeMission.destinationHospital?.location
        ? activeMission.destinationHospital.location
        : activeMission.pickupLocation;

    const nextLat = currLat + (target.lat - currLat) * 0.45;
    const nextLng = currLng + (target.lng - currLng) * 0.45;
    sendLocationUpdate(nextLat, nextLng, 'En-route GPS Telemetry');
  };

  const toggleAvailability = async () => {
    if (!driver) return;
    const nextStatus = driver.availabilityStatus === 'Available' ? 'Offline' : 'Available';
    try {
      await api.put('/driver/availability', { availabilityStatus: nextStatus });
      setNotice(`Duty status updated to ${nextStatus}`);
      await fetchDriverData();
    } catch (err) {
      setError(err.message);
    }
  };

  const driverAmbulanceMarker = driver?.ambulanceId
    ? [
        {
          ...driver.ambulanceId,
          currentLocation: driver.currentLocation,
          driver: { name: user?.name },
        },
      ]
    : [];

  return (
    <DashboardLayout
      title="Ambulance Driver Console"
      subtitle="Live Rescue Requests, Route Navigation & Hospital Handover"
    >
      <div className="space-y-6">
        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} className="underline text-xs font-semibold">
              Dismiss
            </button>
          </div>
        )}
        {notice && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex justify-between">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice('')} className="underline text-xs font-semibold">
              Dismiss
            </button>
          </div>
        )}

        {/* Driver Profile & GPS Bar */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center">
                <Ambulance className="w-7 h-7 text-blue-600" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">{user?.name}</h2>
                  {driver && <StatusBadge label={driver.availabilityStatus} />}
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  Vehicle:{' '}
                  <span className="text-blue-600 font-semibold">
                    {driver?.ambulanceId?.ambulanceNumber || 'Unassigned'}
                  </span>{' '}
                  • {driver?.ambulanceId?.vehicleType || 'No Vehicle'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  License: {driver?.licenseNumber || '—'} • Completed Trips:{' '}
                  {driver?.totalCompletedTrips ?? 0}
                </p>
              </div>
            </div>

            {driver &&
              ['Available', 'Offline'].includes(driver.availabilityStatus) && (
                <button
                  type="button"
                  onClick={toggleAvailability}
                  className={`px-4 py-2 rounded-xl text-xs font-bold border transition ${
                    driver.availabilityStatus === 'Available'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                      : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {driver.availabilityStatus === 'Available'
                    ? 'On Duty (Go Offline)'
                    : 'Offline (Go Available)'}
                </button>
              )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-3 shadow-sm">
            <div>
              <div className="text-xs font-semibold text-blue-600 flex items-center gap-1.5">
                <Compass className="w-4 h-4" /> GPS Telemetry
              </div>
              <p className="text-xs text-slate-600 mt-1">
                {driver?.currentLocation
                  ? `${driver.currentLocation.lat.toFixed(4)}, ${driver.currentLocation.lng.toFixed(
                      4
                    )}`
                  : 'Location unavailable'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleBrowserGps}
                disabled={busyAction}
                className="flex-1 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 transition"
              >
                <Navigation className="w-3.5 h-3.5" /> Update Device GPS
              </button>
              {activeMission && activeMission.driverAccepted && (
                <button
                  type="button"
                  onClick={handleMoveTowardTarget}
                  disabled={busyAction}
                  title="Demonstration helper to step GPS along route"
                  className="px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 font-semibold text-xs transition"
                >
                  Step Route GPS
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Active Rescue Request & Map */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-red-600" />
                Active Rescue Assignment
              </h3>

              {loading ? (
                <p className="text-sm text-slate-500">Checking rescue queue...</p>
              ) : !activeMission ? (
                <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-700">
                    No active rescue requests right now
                  </p>
                  <p className="text-xs text-slate-500">
                    Stay online — new nearby SOS emergencies will appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-red-50/40 border border-red-200 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 text-base">
                        {activeMission.patientName}
                      </span>
                      <div className="flex gap-1.5">
                        <StatusBadge label={activeMission.priority} />
                        <StatusBadge label={activeMission.requestStatus} />
                      </div>
                    </div>

                    <div className="text-xs text-slate-600 space-y-1">
                      <p className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-blue-600" />
                        {activeMission.contactNumber}
                      </p>
                      <p className="flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-red-600 mt-0.5 shrink-0" />
                        <span>{activeMission.pickupLocation?.address}</span>
                      </p>
                      <p className="flex items-start gap-1.5">
                        <HospitalIcon className="w-3.5 h-3.5 text-blue-600 mt-0.5 shrink-0" />
                        <span>
                          Destination:{' '}
                          {activeMission.destinationHospital?.hospitalName ||
                            'Nearest Hospital'}
                        </span>
                      </p>
                    </div>

                    <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-700">
                      <span className="font-semibold text-red-600">
                        {activeMission.patientCondition}:
                      </span>{' '}
                      {activeMission.emergencyDescription}
                    </div>

                    <div className="flex items-center justify-between text-xs text-blue-700 font-semibold pt-1">
                      <span>
                        Distance:{' '}
                        {activeMission.estimatedDistanceKm !== null
                          ? `${activeMission.estimatedDistanceKm} km`
                          : '—'}
                      </span>
                      <span>
                        ETA:{' '}
                        {activeMission.estimatedEtaMinutes
                          ? `~${activeMission.estimatedEtaMinutes} min`
                          : '—'}
                      </span>
                    </div>
                  </div>

                  {/* Accept / Decline if pending */}
                  {activeMission.requestStatus === 'Pending' &&
                    !activeMission.driverAccepted && (
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => handleAccept(activeMission._id)}
                          className="py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition shadow-sm"
                        >
                          <CheckCircle2 className="w-4 h-4" /> Accept Rescue
                        </button>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => handleDecline(activeMission._id)}
                          className="py-3 px-4 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-bold text-sm inline-flex items-center justify-center gap-2 transition"
                        >
                          <XCircle className="w-4 h-4" /> Decline
                        </button>
                      </div>
                    )}

                  {/* Mission Status Progression Controls */}
                  {activeMission.driverAccepted && (
                    <div className="space-y-3">
                      <p className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Update Rescue Progress
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {STATUS_PROGRESSION.filter((s) => s !== 'Completed').map(
                          (status) => {
                            const active = activeMission.requestStatus === status;
                            return (
                              <button
                                key={status}
                                type="button"
                                disabled={busyAction}
                                onClick={() =>
                                  handleStatusUpdate(activeMission._id, status)
                                }
                                className={`px-3 py-2.5 rounded-xl text-xs font-semibold border transition ${
                                  active
                                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                    : 'bg-white hover:bg-blue-50 border-slate-200 text-slate-700'
                                }`}
                              >
                                {status}
                              </button>
                            );
                          }
                        )}
                      </div>

                      <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2">
                        <label className="block text-xs font-semibold text-blue-800">
                          Hospital Handover Confirmation Notes
                        </label>
                        <input
                          value={handoverNotes}
                          onChange={(e) => setHandoverNotes(e.target.value)}
                          placeholder="e.g., Patient transferred to ER Ward 2, vitals recorded."
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900"
                        />
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() =>
                            handleStatusUpdate(activeMission._id, 'Completed')
                          }
                          className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 transition"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Confirm Hospital Handover (Complete Mission)
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Navigation Map */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-base">
                Navigation & Shortest Route Map
              </h3>
              <span className="text-xs text-slate-500">
                Click map to update ambulance GPS manually
              </span>
            </div>
            <EmergencyMap
              pickupLocation={activeMission?.pickupLocation || null}
              ambulances={driverAmbulanceMarker}
              hospitals={hospitals}
              routeCoordinates={activeMission?.routeCoordinates || []}
              selectable
              onSelectLocation={(lat, lng) =>
                sendLocationUpdate(lat, lng, 'Driver Map Pin')
              }
              heightClass="h-96 lg:h-[480px]"
            />
          </div>
        </div>

        {/* Driver History */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <h3 className="font-bold text-slate-900 text-base flex items-center gap-2 mb-4">
            <History className="w-4 h-4 text-blue-600" />
            Completed Emergency History
          </h3>
          {history.length === 0 ? (
            <p className="text-xs text-slate-500">No completed missions recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-200 bg-slate-50">
                  <tr>
                    <th className="py-2.5 px-3">Completed At</th>
                    <th className="py-2.5 px-3">Patient</th>
                    <th className="py-2.5 px-3">Condition</th>
                    <th className="py-2.5 px-3">Pickup</th>
                    <th className="py-2.5 px-3">Hospital</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((item) => (
                    <tr key={item._id}>
                      <td className="py-2.5 px-3 text-slate-600">
                        {new Date(item.completedAt || item.updatedAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {item.patientName}
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusBadge label={item.patientCondition} />
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {item.pickupLocation?.address}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {item.destinationHospital?.hospitalName || '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusBadge label={item.requestStatus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default DriverDashboard;
