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
    <div className="min-h-screen bg-navy-950 text-slate-100">
      {/* Header */}
      <nav className="border-b border-navy-800/80 bg-navy-950/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600 flex items-center justify-center shadow-lg shadow-red-900/40">
              <Ambulance className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-extrabold text-white text-lg tracking-tight">
                Smart Ambulance
              </span>
              <span className="hidden sm:block text-[11px] text-sky-300">
                Intelligent Emergency Rescue & Transfer
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to={getDashboardPathByRole(user.role)}
                className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-navy-950 font-semibold text-sm inline-flex items-center gap-1.5 transition"
              >
                Open Dashboard <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-xl bg-navy-800 hover:bg-navy-700 border border-navy-700 text-sm font-semibold text-white transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-sm font-semibold text-white transition shadow-lg shadow-red-900/30"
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
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-semibold mb-6">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            24/7 Real-Time GPS Dispatch & Route Optimization
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-white leading-tight mb-6">
            Every Second Counts in an{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-red-400 to-sky-400">
              Emergency Rescue
            </span>
          </h1>
          <p className="text-slate-300 text-base sm:text-lg mb-8 leading-relaxed">
            Smart Ambulance connects patients in distress with the nearest available
            emergency vehicle, provides live GPS tracking for families and dispatchers,
            and streamlines hospital handover.
          </p>

          <div className="flex flex-wrap gap-4">
            <Link
              to={user ? getDashboardPathByRole(user.role) : '/login'}
              className="px-6 py-3.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-sm inline-flex items-center gap-2 shadow-xl shadow-red-900/40 transition"
            >
              <PhoneCall className="w-4 h-4" />
              Launch SOS Emergency Portal
            </Link>
            <Link
              to="/register"
              className="px-6 py-3.5 rounded-xl bg-navy-800 hover:bg-navy-700 border border-navy-700 text-white font-semibold text-sm inline-flex items-center gap-2 transition"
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
              color: 'text-red-400 bg-red-500/10 border-red-500/30',
            },
            {
              icon: Activity,
              title: 'Live Socket.IO Telemetry',
              desc: 'Real-time ambulance GPS updates, ETA recalculation, and instant dispatch notifications.',
              color: 'text-sky-400 bg-sky-500/10 border-sky-500/30',
            },
            {
              icon: Clock,
              title: 'End-to-End Rescue Timeline',
              desc: 'Track every stage from SOS trigger, driver acceptance, pickup arrival, to confirmed hospital handover.',
              color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
            },
            {
              icon: ShieldCheck,
              title: 'Role-Based Command Center',
              desc: 'Dedicated dashboards for Patients, Ambulance Drivers, and Emergency Dispatch Administrators.',
              color: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="p-5 rounded-2xl bg-navy-900 border border-navy-800 hover:border-navy-700 transition"
              >
                <div
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center mb-4 ${item.color}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-white mb-2 text-sm">{item.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default LandingPage;
