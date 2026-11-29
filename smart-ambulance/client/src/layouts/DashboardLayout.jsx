import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Ambulance,
  LogOut,
  Menu,
  X,
  Wifi,
  WifiOff,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import NotificationBell from '../components/NotificationBell';

const DashboardLayout = ({
  title,
  subtitle,
  sidebarItems = [],
  activeTab,
  onTabChange,
  children,
}) => {
  const { user, logout } = useAuth();
  const { connected } = useSocket();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 px-4 lg:px-6 py-3 shadow-sm">
        <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {sidebarItems.length > 0 && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="lg:hidden p-2 rounded-lg bg-blue-50 text-blue-700 border border-blue-200"
                aria-label="Toggle Menu"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            )}
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-600 to-red-700 flex items-center justify-center shadow-md shadow-red-600/20">
              <Ambulance className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                {title || 'Smart Ambulance'}
              </h1>
              {subtitle && (
                <p className="text-xs text-blue-600 font-medium hidden sm:block">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <span
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                connected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              {connected ? (
                <>
                  <Wifi className="w-3.5 h-3.5" /> Live Socket
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5" /> Reconnecting
                </>
              )}
            </span>

            <NotificationBell />

            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200">
              <ShieldAlert className="w-4 h-4 text-blue-600" />
              <div className="text-left">
                <div className="text-xs font-semibold text-slate-900 leading-none">
                  {user?.name}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-blue-700 font-bold mt-0.5">
                  {user?.role}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-red-50 hover:text-red-700 hover:border-red-300 border border-slate-200 text-xs font-semibold text-slate-700 transition"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 flex max-w-[1600px] w-full mx-auto">
        {sidebarItems.length > 0 && (
          <>
            {/* Desktop Sidebar */}
            <aside className="hidden lg:flex flex-col w-64 shrink-0 bg-white border-r border-slate-200 p-4 gap-1.5">
              {sidebarItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/25'
                        : 'text-slate-700 hover:bg-blue-50 hover:text-blue-700 border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </span>
                    {item.badge > 0 && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          active ? 'bg-red-500 text-white' : 'bg-red-600 text-white'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </aside>

            {/* Mobile Drawer */}
            {mobileMenuOpen && (
              <div className="fixed inset-0 z-50 lg:hidden flex">
                <div
                  className="fixed inset-0 bg-slate-900/40"
                  onClick={() => setMobileMenuOpen(false)}
                />
                <aside className="relative w-64 bg-white border-r border-slate-200 p-4 flex flex-col gap-1.5 z-10 shadow-2xl">
                  <div className="flex items-center justify-between mb-3 pb-3 border-b border-slate-200">
                    <span className="font-bold text-slate-900">Command Navigation</span>
                    <button
                      type="button"
                      onClick={() => setMobileMenuOpen(false)}
                      className="text-slate-500"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  {sidebarItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onTabChange(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold ${
                          active
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-700 hover:bg-blue-50 hover:text-blue-700'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon className="w-4 h-4" />
                          {item.label}
                        </span>
                        {item.badge > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-600 text-white">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </aside>
              </div>
            )}
          </>
        )}

        <main className="flex-1 p-4 sm:p-6 overflow-x-hidden">{children}</main>
      </div>
    </div>
  );
};

export default DashboardLayout;
