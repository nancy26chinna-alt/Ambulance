import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Ambulance, AlertCircle, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getDashboardPathByRole } from '../components/ProtectedRoute';

const RegisterPage = () => {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState('patient');
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    address: '',
    licenseNumber: '',
    ambulanceNumber: '',
    vehicleType: 'Advanced Life Support (ALS)',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        name: form.name,
        email: form.email,
        phone: form.phone,
        password: form.password,
        address: form.address,
        role,
      };
      if (role === 'driver') {
        payload.licenseNumber = form.licenseNumber;
        if (form.ambulanceNumber) {
          payload.ambulanceNumber = form.ambulanceNumber;
          payload.vehicleType = form.vehicleType;
        }
      }
      const user = await register(payload);
      navigate(getDashboardPathByRole(user.role), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-navy-950 flex flex-col justify-center items-center p-4 py-10">
      <div className="w-full max-w-lg">
        <Link to="/" className="flex items-center justify-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-red-600 to-red-700 flex items-center justify-center shadow-xl">
            <Ambulance className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-white">Smart Ambulance</h1>
            <p className="text-xs text-sky-300">Account Registration</p>
          </div>
        </Link>

        <div className="bg-navy-900 border border-navy-800 rounded-2xl p-6 sm:p-8 shadow-2xl">
          <h2 className="text-xl font-bold text-white mb-1">Create your account</h2>
          <p className="text-sm text-slate-400 mb-5">
            Register as a Patient / Public User or Ambulance Driver
          </p>

          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-navy-950 border border-navy-800 mb-5">
            {['patient', 'driver'].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                className={`py-2 rounded-lg text-sm font-semibold capitalize transition ${
                  role === r
                    ? 'bg-sky-500 text-navy-950 shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {r === 'patient' ? 'Patient / Public' : 'Ambulance Driver'}
              </button>
            ))}
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-200 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Full Name *
                </label>
                <input
                  name="name"
                  required
                  value={form.name}
                  onChange={handleChange}
                  placeholder="John Doe"
                  className="w-full bg-navy-950 border border-navy-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Phone Number *
                </label>
                <input
                  name="phone"
                  required
                  value={form.phone}
                  onChange={handleChange}
                  placeholder="+91-98XXXXXXXX"
                  className="w-full bg-navy-950 border border-navy-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  name="email"
                  required
                  value={form.email}
                  onChange={handleChange}
                  placeholder="you@example.com"
                  className="w-full bg-navy-950 border border-navy-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Password (min 6 chars) *
                </label>
                <input
                  type="password"
                  name="password"
                  required
                  minLength={6}
                  value={form.password}
                  onChange={handleChange}
                  placeholder="••••••••"
                  className="w-full bg-navy-950 border border-navy-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Address / Base Zone
              </label>
              <input
                name="address"
                value={form.address}
                onChange={handleChange}
                placeholder="City, Area or Street Address"
                className="w-full bg-navy-950 border border-navy-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-400"
              />
            </div>

            {role === 'driver' && (
              <div className="p-4 rounded-xl bg-navy-950/70 border border-sky-500/30 space-y-3">
                <p className="text-xs font-semibold text-sky-300 uppercase tracking-wider">
                  Driver & Vehicle Details
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      License Number *
                    </label>
                    <input
                      name="licenseNumber"
                      required={role === 'driver'}
                      value={form.licenseNumber}
                      onChange={handleChange}
                      placeholder="DL-01-2024-12345"
                      className="w-full bg-navy-900 border border-navy-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Ambulance Number
                    </label>
                    <input
                      name="ambulanceNumber"
                      value={form.ambulanceNumber}
                      onChange={handleChange}
                      placeholder="DL-01-AMB-999"
                      className="w-full bg-navy-900 border border-navy-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Vehicle Type
                  </label>
                  <select
                    name="vehicleType"
                    value={form.vehicleType}
                    onChange={handleChange}
                    className="w-full bg-navy-900 border border-navy-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
                  >
                    <option>Basic Life Support (BLS)</option>
                    <option>Advanced Life Support (ALS)</option>
                    <option>Cardiac Care Unit</option>
                    <option>Neonatal ICU</option>
                  </select>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition"
            >
              <UserPlus className="w-4 h-4" />
              {submitting ? 'Creating account...' : 'Create Account'}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-400">
            Already registered?{' '}
            <Link to="/login" className="text-sky-400 hover:text-sky-300 font-semibold">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;
