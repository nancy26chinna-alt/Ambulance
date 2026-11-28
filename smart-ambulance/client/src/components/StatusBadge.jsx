import React from 'react';

const STATUS_STYLES = {
  Available: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Completed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Pending: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Assigned: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  'On the Way': 'bg-sky-500/20 text-sky-200 border-sky-400/40',
  'Arrived at Pickup': 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40',
  'Patient Picked Up': 'bg-purple-500/20 text-purple-200 border-purple-400/40',
  'Reached Hospital': 'bg-teal-500/20 text-teal-200 border-teal-400/40',
  Cancelled: 'bg-slate-600/20 text-slate-300 border-slate-500/30',
  'No Ambulance Available': 'bg-red-500/20 text-red-300 border-red-500/40',
  Critical: 'bg-red-600/25 text-red-200 border-red-500/50',
  High: 'bg-orange-500/20 text-orange-200 border-orange-500/40',
  Serious: 'bg-orange-500/20 text-orange-200 border-orange-500/40',
  Medium: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
  Moderate: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
  Low: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  'General Emergency': 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  Maintenance: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
  Offline: 'bg-slate-600/20 text-slate-400 border-slate-600/30',
};

const StatusBadge = ({ label, className = '' }) => {
  const style =
    STATUS_STYLES[label] || 'bg-slate-700/40 text-slate-200 border-slate-600/40';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${style} ${className}`}
    >
      {label}
    </span>
  );
};

export default StatusBadge;
