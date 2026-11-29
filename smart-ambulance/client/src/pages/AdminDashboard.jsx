import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  Map as MapIcon,
  Siren,
  Truck,
  BarChart3,
  Settings,
  Plus,
  RefreshCw,
  CheckCircle2,
  Clock,
  Activity,
  Users,
  Building2,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import EmergencyMap from '../components/EmergencyMap';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../services/api';

const AdminDashboard = () => {
  const { user, refreshProfile } = useAuth();
  const { socket } = useSocket();

  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [emergencies, setEmergencies] = useState([]);
  const [ambulances, setAmbulances] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [reports, setReports] = useState(null);
  const [usersList, setUsersList] = useState([]);
  const [driversList, setDriversList] = useState([]);
  const [settings, setSettings] = useState(null);

  const [statusFilter, setStatusFilter] = useState('All');
  const [assignModalEmergency, setAssignModalEmergency] = useState(null);
  const [selectedAmbulanceId, setSelectedAmbulanceId] = useState('');
  const [timelineModalEmergency, setTimelineModalEmergency] = useState(null);

  const [showAddAmbulance, setShowAddAmbulance] = useState(false);
  const [newAmb, setNewAmb] = useState({
    ambulanceNumber: '',
    vehicleType: 'Advanced Life Support (ALS)',
    driverName: '',
    driverEmail: '',
    driverPhone: '',
    licenseNumber: '',
    lat: 28.6139,
    lng: 77.209,
    address: 'Central Station',
  });

  const [newHosp, setNewHosp] = useState({
    hospitalName: '',
    address: '',
    contactNumber: '',
    lat: 28.61,
    lng: 77.22,
    emergencyBedsAvailable: 20,
  });

  const [adminProfile, setAdminProfile] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    address: user?.address || '',
  });

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadDashboardData = useCallback(async () => {
    try {
      const [dashRes, emRes, ambRes, repRes] = await Promise.all([
        api.get('/admin/dashboard'),
        api.get('/admin/emergencies'),
        api.get('/admin/ambulances'),
        api.get('/admin/reports'),
      ]);
      setStats(dashRes.data.stats);
      setHospitals(dashRes.data.hospitals || []);
      setEmergencies(emRes.data.emergencies || []);
      setAmbulances(ambRes.data.ambulances || []);
      setReports(repRes.data.report);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  const loadSettingsData = useCallback(async () => {
    try {
      const [uRes, dRes, hRes, sRes] = await Promise.all([
        api.get('/admin/users'),
        api.get('/admin/drivers'),
        api.get('/admin/hospitals'),
        api.get('/admin/settings'),
      ]);
      setUsersList(uRes.data.users || []);
      setDriversList(dRes.data.drivers || []);
      setHospitals(hRes.data.hospitals || []);
      setSettings(sRes.data.settings);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
    loadSettingsData();
  }, [loadDashboardData, loadSettingsData]);

  useEffect(() => {
    if (!socket) return undefined;
    const onLiveChange = () => {
      loadDashboardData();
    };
    socket.on('emergency:new', onLiveChange);
    socket.on('emergency:updated', onLiveChange);
    socket.on('ambulance:location', onLiveChange);

    return () => {
      socket.off('emergency:new', onLiveChange);
      socket.off('emergency:updated', onLiveChange);
      socket.off('ambulance:location', onLiveChange);
    };
  }, [socket, loadDashboardData]);

  const handleAssignAmbulance = async (e) => {
    e.preventDefault();
    if (!assignModalEmergency || !selectedAmbulanceId) return;
    try {
      const { data } = await api.put(
        `/admin/emergencies/${assignModalEmergency._id}/assign`,
        { ambulanceId: selectedAmbulanceId }
      );
      setNotice(data.message);
      setAssignModalEmergency(null);
      setSelectedAmbulanceId('');
      await loadDashboardData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateAmbulance = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post('/admin/ambulances', newAmb);
      setNotice(data.message);
      setShowAddAmbulance(false);
      setNewAmb({
        ambulanceNumber: '',
        vehicleType: 'Advanced Life Support (ALS)',
        driverName: '',
        driverEmail: '',
        driverPhone: '',
        licenseNumber: '',
        lat: 28.6139,
        lng: 77.209,
        address: 'Central Station',
      });
      await loadDashboardData();
      await loadSettingsData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAmbulanceStatusChange = async (ambId, availabilityStatus) => {
    try {
      await api.put(`/admin/ambulances/${ambId}`, { availabilityStatus });
      setNotice('Ambulance availability updated');
      await loadDashboardData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleUserActive = async (u) => {
    try {
      await api.put(`/admin/users/${u._id}`, { isActive: !u.isActive });
      setNotice(`Updated account status for ${u.name}`);
      await loadSettingsData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateHospital = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post('/admin/hospitals', newHosp);
      setNotice(data.message);
      setNewHosp({
        hospitalName: '',
        address: '',
        contactNumber: '',
        lat: 28.61,
        lng: 77.22,
        emergencyBedsAvailable: 20,
      });
      await loadSettingsData();
      await loadDashboardData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.put('/admin/settings', settings);
      setSettings(data.settings);
      setNotice('System configuration saved');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveAdminProfile = async (e) => {
    e.preventDefault();
    try {
      await api.put('/auth/profile', adminProfile);
      await refreshProfile();
      setNotice('Administrator profile updated');
    } catch (err) {
      setError(err.message);
    }
  };

  const filteredEmergencies =
    statusFilter === 'All'
      ? emergencies
      : emergencies.filter((e) => e.requestStatus === statusFilter);

  const activeMapEmergencies = emergencies.filter(
    (e) => !['Completed', 'Cancelled'].includes(e.requestStatus)
  );

  const sidebarItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'map', label: 'Live Emergency Map', icon: MapIcon },
    {
      id: 'emergencies',
      label: 'Emergency Requests',
      icon: Siren,
      badge: stats?.pendingRequests || 0,
    },
    { id: 'ambulances', label: 'Ambulance Fleet', icon: Truck },
    { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
    { id: 'settings', label: 'Settings & Admin', icon: Settings },
  ];

  return (
    <DashboardLayout
      title="Emergency Command & Dispatch Center"
      subtitle="Real-Time Fleet Coordination, Live Map & Rescue Analytics"
      sidebarItems={sidebarItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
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

        {/* A. OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">Dispatch Overview</h2>
              <button
                type="button"
                onClick={loadDashboardData}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-xs font-semibold text-blue-700"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {[
                {
                  label: 'Total Requests',
                  value: stats?.totalRequests ?? 0,
                  accent: 'border-slate-200 text-slate-900',
                },
                {
                  label: 'Active Emergencies',
                  value: stats?.activeEmergencies ?? 0,
                  accent: 'border-red-200 bg-red-50/40 text-red-700',
                },
                {
                  label: 'Available Ambulances',
                  value: stats?.availableAmbulances ?? 0,
                  accent: 'border-emerald-200 bg-emerald-50/40 text-emerald-700',
                },
                {
                  label: 'Busy Ambulances',
                  value: stats?.busyAmbulances ?? 0,
                  accent: 'border-blue-200 bg-blue-50/40 text-blue-700',
                },
                {
                  label: 'Completed Rescues',
                  value: stats?.completedOperations ?? 0,
                  accent: 'border-blue-200 text-blue-800',
                },
              ].map((card) => (
                <div
                  key={card.label}
                  className={`bg-white border rounded-2xl p-4 shadow-sm ${card.accent}`}
                >
                  <p className="text-xs text-slate-500 font-semibold">{card.label}</p>
                  <p className="text-3xl font-extrabold mt-2">{card.value}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-sm">
                <h3 className="font-bold text-slate-900 text-sm">
                  Live Fleet & Incident Snapshot
                </h3>
                <EmergencyMap
                  emergencies={activeMapEmergencies}
                  ambulances={ambulances}
                  hospitals={hospitals}
                  heightClass="h-80"
                />
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-sm">
                <h3 className="font-bold text-slate-900 text-sm">Recent Incoming Requests</h3>
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {emergencies.slice(0, 6).map((em) => (
                    <div
                      key={em._id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-slate-900 truncate">
                            {em.patientName}
                          </span>
                          <StatusBadge label={em.priority} />
                        </div>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {em.pickupLocation?.address}
                        </p>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <StatusBadge label={em.requestStatus} />
                        {!['Completed', 'Cancelled'].includes(em.requestStatus) && (
                          <button
                            type="button"
                            onClick={() => {
                              setAssignModalEmergency(em);
                              setSelectedAmbulanceId(em.assignedAmbulance?._id || '');
                            }}
                            className="block ml-auto text-[11px] font-semibold text-blue-600 hover:underline"
                          >
                            Assign / Reassign
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* B. LIVE EMERGENCY MAP */}
        {activeTab === 'map' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Live Emergency Map</h2>
                <p className="text-xs text-slate-500">
                  Showing {activeMapEmergencies.length} active emergencies, {ambulances.length}{' '}
                  ambulances, and {hospitals.length} hospitals
                </p>
              </div>
              <button
                type="button"
                onClick={loadDashboardData}
                className="px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Sync Live Positions
              </button>
            </div>
            <EmergencyMap
              emergencies={activeMapEmergencies}
              ambulances={ambulances}
              hospitals={hospitals}
              heightClass="h-[520px]"
            />
          </div>
        )}

        {/* C. EMERGENCY REQUEST MANAGEMENT */}
        {activeTab === 'emergencies' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold text-slate-900">
                Emergency Request Management
              </h2>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
              >
                {[
                  'All',
                  'Pending',
                  'Assigned',
                  'On the Way',
                  'Arrived at Pickup',
                  'Patient Picked Up',
                  'Reached Hospital',
                  'Completed',
                  'Cancelled',
                ].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-200 bg-slate-50">
                  <tr>
                    <th className="py-2.5 px-3">Patient</th>
                    <th className="py-2.5 px-3">Priority / Condition</th>
                    <th className="py-2.5 px-3">Pickup Location</th>
                    <th className="py-2.5 px-3">Assigned Ambulance</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEmergencies.map((em) => (
                    <tr key={em._id} className="hover:bg-blue-50/40">
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{em.patientName}</div>
                        <div className="text-slate-500">{em.contactNumber}</div>
                      </td>
                      <td className="py-3 px-3 space-y-1">
                        <StatusBadge label={em.priority} />
                        <div className="text-slate-600">{em.patientCondition}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-600 max-w-xs">
                        {em.pickupLocation?.address}
                      </td>
                      <td className="py-3 px-3">
                        {em.assignedAmbulance ? (
                          <div>
                            <div className="font-semibold text-blue-600">
                              {em.assignedAmbulance.ambulanceNumber}
                            </div>
                            <div className="text-slate-500">
                              {em.assignedDriver?.userId?.name || 'Driver'}
                            </div>
                          </div>
                        ) : (
                          <span className="text-amber-700 font-medium">Unassigned</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge label={em.requestStatus} />
                      </td>
                      <td className="py-3 px-3 space-x-2 whitespace-nowrap">
                        {!['Completed', 'Cancelled'].includes(em.requestStatus) && (
                          <button
                            type="button"
                            onClick={() => {
                              setAssignModalEmergency(em);
                              setSelectedAmbulanceId(em.assignedAmbulance?._id || '');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 font-semibold"
                          >
                            {em.assignedAmbulance ? 'Reassign' : 'Assign'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setTimelineModalEmergency(em)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                        >
                          Timeline
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* D. AMBULANCE MANAGEMENT */}
        {activeTab === 'ambulances' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">Ambulance Fleet Management</h2>
              <button
                type="button"
                onClick={() => setShowAddAmbulance((v) => !v)}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" /> Register Ambulance
              </button>
            </div>

            {showAddAmbulance && (
              <form
                onSubmit={handleCreateAmbulance}
                className="bg-white border border-blue-200 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 shadow-sm"
              >
                <input
                  required
                  placeholder="Ambulance Number (e.g., DL-01-AMB-505)"
                  value={newAmb.ambulanceNumber}
                  onChange={(e) =>
                    setNewAmb((p) => ({ ...p, ambulanceNumber: e.target.value }))
                  }
                  className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
                <select
                  value={newAmb.vehicleType}
                  onChange={(e) =>
                    setNewAmb((p) => ({ ...p, vehicleType: e.target.value }))
                  }
                  className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                >
                  <option>Basic Life Support (BLS)</option>
                  <option>Advanced Life Support (ALS)</option>
                  <option>Cardiac Care Unit</option>
                  <option>Neonatal ICU</option>
                </select>
                <input
                  required
                  placeholder="Station Address"
                  value={newAmb.address}
                  onChange={(e) => setNewAmb((p) => ({ ...p, address: e.target.value }))}
                  className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
                <input
                  required
                  placeholder="Driver Full Name"
                  value={newAmb.driverName}
                  onChange={(e) =>
                    setNewAmb((p) => ({ ...p, driverName: e.target.value }))
                  }
                  className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
                <input
                  required
                  type="email"
                  placeholder="Driver Email"
                  value={newAmb.driverEmail}
                  onChange={(e) =>
                    setNewAmb((p) => ({ ...p, driverEmail: e.target.value }))
                  }
                  className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
                <input
                  required
                  placeholder="Driver Phone"
                  value={newAmb.driverPhone}
                  onChange={(e) =>
                    setNewAmb((p) => ({ ...p, driverPhone: e.target.value }))
                  }
                  className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
                <input
                  required
                  placeholder="License Number"
                  value={newAmb.licenseNumber}
                  onChange={(e) =>
                    setNewAmb((p) => ({ ...p, licenseNumber: e.target.value }))
                  }
                  className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
                <input
                  type="number"
                  step="any"
                  placeholder="Latitude"
                  value={newAmb.lat}
                  onChange={(e) =>
                    setNewAmb((p) => ({ ...p, lat: Number(e.target.value) }))
                  }
                  className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
                <input
                  type="number"
                  step="any"
                  placeholder="Longitude"
                  value={newAmb.lng}
                  onChange={(e) =>
                    setNewAmb((p) => ({ ...p, lng: Number(e.target.value) }))
                  }
                  className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
                <div className="sm:col-span-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddAmbulance(false)}
                    className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                  >
                    Save Ambulance & Driver
                  </button>
                </div>
              </form>
            )}

            <div className="bg-white border border-slate-200 rounded-2xl p-5 overflow-x-auto shadow-sm">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-200 bg-slate-50">
                  <tr>
                    <th className="py-2.5 px-3">Ambulance</th>
                    <th className="py-2.5 px-3">Vehicle Type</th>
                    <th className="py-2.5 px-3">Driver</th>
                    <th className="py-2.5 px-3">Current Location</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Update Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ambulances.map((amb) => (
                    <tr key={amb._id}>
                      <td className="py-3 px-3 font-bold text-slate-900">
                        {amb.ambulanceNumber}
                      </td>
                      <td className="py-3 px-3 font-medium text-blue-600">
                        {amb.vehicleType}
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        {amb.driverId?.userId?.name || 'Unassigned'}
                        <div className="text-slate-500">
                          {amb.driverId?.userId?.phone || ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-600">
                        {amb.currentLocation?.address || '—'} (
                        {amb.currentLocation?.lat?.toFixed(3)},{' '}
                        {amb.currentLocation?.lng?.toFixed(3)})
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge label={amb.availabilityStatus} />
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={amb.availabilityStatus}
                          onChange={(e) =>
                            handleAmbulanceStatusChange(amb._id, e.target.value)
                          }
                          className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs text-slate-900"
                        >
                          <option>Available</option>
                          <option>Assigned</option>
                          <option>On the Way</option>
                          <option>Maintenance</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* E. REPORTS & ANALYTICS */}
        {activeTab === 'reports' && reports && (
          <div className="space-y-6">
            <h2 className="text-xl font-bold text-slate-900">Reports & Analytics</h2>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  icon: Activity,
                  label: 'Total Requests',
                  value: reports.totalRequests,
                  color: 'text-blue-600',
                },
                {
                  icon: Clock,
                  label: 'Avg Response Time',
                  value: `${reports.avgResponseTimeMin} min`,
                  color: 'text-red-600',
                },
                {
                  icon: CheckCircle2,
                  label: 'Completed Transfers',
                  value: reports.completedTransfers,
                  color: 'text-emerald-600',
                },
                {
                  icon: Truck,
                  label: 'Fleet Utilization',
                  value: `${reports.ambulanceUtilizationPct}%`,
                  color: 'text-blue-700',
                },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <div
                    key={m.label}
                    className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm"
                  >
                    <div className={`flex items-center gap-2 text-xs font-semibold ${m.color}`}>
                      <Icon className="w-4 h-4" /> {m.label}
                    </div>
                    <p className="text-2xl font-extrabold text-slate-900 mt-2">{m.value}</p>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-sm">
                <h3 className="font-bold text-slate-900 text-sm">
                  Requests by Medical Condition
                </h3>
                {Object.entries(reports.byCondition || {}).map(([cond, count]) => {
                  const pct = reports.totalRequests
                    ? Math.round((count / reports.totalRequests) * 100)
                    : 0;
                  return (
                    <div key={cond} className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-600 font-medium">
                        <span>{cond}</span>
                        <span>
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-red-600 to-blue-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-sm">
                <h3 className="font-bold text-slate-900 text-sm">Requests by Status</h3>
                {Object.entries(reports.byStatus || {}).map(([st, count]) => {
                  const pct = reports.totalRequests
                    ? Math.round((count / reports.totalRequests) * 100)
                    : 0;
                  return (
                    <div key={st} className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-600 font-medium">
                        <span>{st}</span>
                        <span>
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-blue-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* F. SETTINGS */}
        {activeTab === 'settings' && (
          <div className="space-y-6">
            <h2 className="text-xl font-bold text-slate-900">
              System Settings, Hospitals & User Management
            </h2>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Admin Profile */}
              <form
                onSubmit={handleSaveAdminProfile}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-sm"
              >
                <h3 className="font-bold text-slate-900 text-sm">Admin Profile</h3>
                <input
                  value={adminProfile.name}
                  onChange={(e) =>
                    setAdminProfile((p) => ({ ...p, name: e.target.value }))
                  }
                  placeholder="Full Name"
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
                <input
                  value={adminProfile.phone}
                  onChange={(e) =>
                    setAdminProfile((p) => ({ ...p, phone: e.target.value }))
                  }
                  placeholder="Phone"
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
                <input
                  value={adminProfile.address}
                  onChange={(e) =>
                    setAdminProfile((p) => ({ ...p, address: e.target.value }))
                  }
                  placeholder="Command Center Address"
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs"
                >
                  Save Profile
                </button>
              </form>

              {/* System Config */}
              {settings && (
                <form
                  onSubmit={handleSaveSettings}
                  className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-sm"
                >
                  <h3 className="font-bold text-slate-900 text-sm">
                    Dispatch Algorithm Configuration
                  </h3>
                  <label className="flex items-center justify-between text-xs text-slate-700 font-medium">
                    <span>Auto-Dispatch Nearest Ambulance on SOS</span>
                    <input
                      type="checkbox"
                      checked={settings.autoDispatchEnabled}
                      onChange={(e) =>
                        setSettings((p) => ({
                          ...p,
                          autoDispatchEnabled: e.target.checked,
                        }))
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-slate-700 font-medium">
                    <span>Email Notifications (Nodemailer)</span>
                    <input
                      type="checkbox"
                      checked={settings.emailNotificationsEnabled}
                      onChange={(e) =>
                        setSettings((p) => ({
                          ...p,
                          emailNotificationsEnabled: e.target.checked,
                        }))
                      }
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-[11px] text-slate-500">Max Radius (km)</span>
                      <input
                        type="number"
                        value={settings.maxSearchRadiusKm}
                        onChange={(e) =>
                          setSettings((p) => ({
                            ...p,
                            maxSearchRadiusKm: Number(e.target.value),
                          }))
                        }
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 mt-1"
                      />
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500">
                        Urban Avg Speed (km/h)
                      </span>
                      <input
                        type="number"
                        value={settings.averageUrbanSpeedKmph}
                        onChange={(e) =>
                          setSettings((p) => ({
                            ...p,
                            averageUrbanSpeedKmph: Number(e.target.value),
                          }))
                        }
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 mt-1"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs"
                  >
                    Save System Configuration
                  </button>
                </form>
              )}
            </div>

            {/* Hospitals Management */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Building2 className="w-4 h-4 text-red-600" /> Manage Partner Hospitals (
                {hospitals.length})
              </h3>
              <form
                onSubmit={handleCreateHospital}
                className="grid grid-cols-1 sm:grid-cols-6 gap-2"
              >
                <input
                  required
                  placeholder="Hospital Name"
                  value={newHosp.hospitalName}
                  onChange={(e) =>
                    setNewHosp((p) => ({ ...p, hospitalName: e.target.value }))
                  }
                  className="sm:col-span-2 bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
                <input
                  required
                  placeholder="Address"
                  value={newHosp.address}
                  onChange={(e) => setNewHosp((p) => ({ ...p, address: e.target.value }))}
                  className="sm:col-span-2 bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
                <input
                  required
                  placeholder="Phone"
                  value={newHosp.contactNumber}
                  onChange={(e) =>
                    setNewHosp((p) => ({ ...p, contactNumber: e.target.value }))
                  }
                  className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
                >
                  Add Hospital
                </button>
              </form>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {hospitals.map((h) => (
                  <div
                    key={h._id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
                  >
                    <div>
                      <div className="font-semibold text-xs text-slate-900">
                        {h.hospitalName}
                      </div>
                      <div className="text-[11px] text-slate-500">{h.address}</div>
                    </div>
                    <span className="text-xs font-semibold text-blue-700">
                      {h.emergencyBedsAvailable} beds
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Users & Drivers Management */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-sm">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" /> Manage Users & Drivers (
                {usersList.length} users / {driversList.length} drivers)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500 border-b border-slate-200 bg-slate-50">
                    <tr>
                      <th className="py-2 px-3">Name</th>
                      <th className="py-2 px-3">Email</th>
                      <th className="py-2 px-3">Role</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {usersList.map((u) => (
                      <tr key={u._id}>
                        <td className="py-2 px-3 font-semibold text-slate-900">{u.name}</td>
                        <td className="py-2 px-3 text-slate-600">{u.email}</td>
                        <td className="py-2 px-3 uppercase font-semibold text-blue-600">
                          {u.role}
                        </td>
                        <td className="py-2 px-3">
                          <StatusBadge label={u.isActive ? 'Available' : 'Offline'} />
                        </td>
                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() => handleToggleUserActive(u)}
                            className="text-blue-600 font-semibold hover:underline"
                          >
                            {u.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Assign / Reassign Modal */}
      {assignModalEmergency && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="font-bold text-slate-900 text-lg">
              Assign Ambulance to {assignModalEmergency.patientName}
            </h3>
            <form onSubmit={handleAssignAmbulance} className="space-y-4">
              <select
                required
                value={selectedAmbulanceId}
                onChange={(e) => setSelectedAmbulanceId(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-slate-900"
              >
                <option value="">Select Ambulance...</option>
                {ambulances
                  .filter((a) => a.driverId)
                  .map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.ambulanceNumber} ({a.vehicleType}) — {a.availabilityStatus} —{' '}
                      {a.driverId?.userId?.name}
                    </option>
                  ))}
              </select>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssignModalEmergency(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                >
                  Confirm Dispatch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Timeline Modal */}
      {timelineModalEmergency && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-base">
                Rescue Timeline: {timelineModalEmergency.patientName}
              </h3>
              <button
                type="button"
                onClick={() => setTimelineModalEmergency(null)}
                className="text-xs text-slate-500 hover:text-slate-900 font-semibold"
              >
                Close
              </button>
            </div>
            <div className="space-y-3 max-h-80 overflow-y-auto">
              {(timelineModalEmergency.statusTimeline || []).map((entry, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <StatusBadge label={entry.status} />
                    <span className="text-[11px] text-slate-500">
                      {new Date(entry.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700">{entry.note}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default AdminDashboard;
