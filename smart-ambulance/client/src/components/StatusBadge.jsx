import React from 'react';

const STATUS_STYLES = {
  Available: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  Assigned: 'bg-blue-50 text-blue-700 border-blue-200',
  'On the Way': 'bg-blue-100 text-blue-800 border-blue-300',
  'Arrived at Pickup': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Patient Picked Up': 'bg-blue-600 text-white border-blue-600',
  'Reached Hospital': 'bg-teal-50 text-teal-700 border-teal-200',
  Cancelled: 'bg-slate-100 text-slate-600 border-slate-300',
  'No Ambulance Available': 'bg-red-50 text-red-700 border-red-200',
  Critical: 'bg-red-600 text-white border-red-600',
  High: 'bg-red-50 text-red-700 border-red-200',
  Serious: 'bg-red-50 text-red-700 border-red-200',
  Medium: 'bg-amber-50 text-amber-700 border-amber-200',
  Moderate: 'bg-amber-50 text-amber-700 border-amber-200',
  Low: 'bg-blue-50 text-blue-700 border-blue-200',
  'General Emergency': 'bg-blue-50 text-blue-700 border-blue-200',
  Maintenance: 'bg-slate-100 text-slate-700 border-slate-300',
  Offline: 'bg-slate-100 text-slate-600 border-slate-300',
};

const StatusBadge = ({ label, className = '' }) => {
  const style =
    STATUS_STYLES[label] || 'bg-slate-100 text-slate-700 border-slate-300';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${style} ${className}`}
    >
      {label}
    </span>
  );
};

export default StatusBadge;
