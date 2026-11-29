import React from 'react';
import { Link } from 'react-router-dom';
import {
  Ambulance,
  MapPin,
  Radio,
  ShieldCheck,
  Clock,
  Activity,
  ArrowRight,
  PhoneCall,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getDashboardPathByRole } from '../components/ProtectedRoute';

const LandingPage = () => {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-gradient-to-b from-white via-blue-50/40 to-white text-slate-900">
      {/* Header */}
      <nav className="border-b border-slate-200 bg-white/95 backdrop-blur sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600 flex items-center justify-center shadow-md shadow-red-600/25">
              <Ambulance className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-extrabold text-slate-900 text-lg tracking-tight">
                Smart Ambulance
              </span>
              <span className="hidden sm:block text-[11px] font-semibold text-blue-600">
                Intelligent Emergency Rescue & Transfer
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to={getDashboardPathByRole(user.role)}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm inline-flex items-center gap-1.5 shadow-sm transition"
              >
                Open Dashboard <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-xl bg-white hover:bg-blue-50 border border-blue-200 text-sm font-semibold text-blue-700 transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-sm font-semibold text-white transition shadow-md shadow-red-600/20"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-xs font-semibold mb-6">
            <Radio className="w-3.5 h-3.5 text-red-600 animate-pulse" />
            24/7 Real-Time GPS Dispatch & Route Optimization
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-900 leading-tight mb-6">
            Every Second Counts in an{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-red-600 to-blue-600">
              Emergency Rescue
            </span>
          </h1>
          <p className="text-slate-600 text-base sm:text-lg mb-8 leading-relaxed">
            Smart Ambulance connects patients in distress with the nearest available
            emergency vehicle, provides live GPS tracking for families and dispatchers,
            and streamlines hospital handover.
          </p>

          <div className="flex flex-wrap gap-4">
            <Link
              to={user ? getDashboardPathByRole(user.role) : '/login'}
              className="px-6 py-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm inline-flex items-center gap-2 shadow-lg shadow-red-600/25 transition"
            >
              <PhoneCall className="w-4 h-4" />
              Launch SOS Emergency Portal
            </Link>
            <Link
              to="/register"
              className="px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm inline-flex items-center gap-2 shadow-md shadow-blue-600/20 transition"
            >
              Join as Patient or Driver
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            {
              icon: MapPin,
              title: 'Nearest Ambulance Matching',
              desc: 'Haversine & road-route scoring identifies the closest suitable BLS, ALS, or Cardiac unit automatically.',
              color: 'text-red-600 bg-red-50 border-red-200',
            },
            {
              icon: Activity,
              title: 'Live Socket.IO Telemetry',
              desc: 'Real-time ambulance GPS updates, ETA recalculation, and instant dispatch notifications.',
              color: 'text-blue-600 bg-blue-50 border-blue-200',
            },
            {
              icon: Clock,
              title: 'End-to-End Rescue Timeline',
              desc: 'Track every stage from SOS trigger, driver acceptance, pickup arrival, to confirmed hospital handover.',
              color: 'text-red-600 bg-red-50 border-red-200',
            },
            {
              icon: ShieldCheck,
              title: 'Role-Based Command Center',
              desc: 'Dedicated dashboards for Patients, Ambulance Drivers, and Emergency Dispatch Administrators.',
              color: 'text-blue-600 bg-blue-50 border-blue-200',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="p-5 rounded-2xl bg-white border border-slate-200 hover:border-blue-300 shadow-sm hover:shadow-md transition"
              >
                <div
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center mb-4 ${item.color}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-900 mb-2 text-sm">{item.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default LandingPage;
