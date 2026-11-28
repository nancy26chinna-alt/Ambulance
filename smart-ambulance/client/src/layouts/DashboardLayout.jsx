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
    <div className="min-h-screen bg-navy-950 text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 bg-navy-900/95 backdrop-blur border-b border-navy-800 px-4 lg:px-6 py-3">
        <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {sidebarItems.length > 0 && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="lg:hidden p-2 rounded-lg bg-navy-800 text-slate-200"
                aria-label="Toggle Menu"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            )}
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-600 to-red-700 flex items-center justify-center shadow-lg shadow-red-900/40">
              <Ambulance className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-white leading-tight">
                {title || 'Smart Ambulance'}
              </h1>
              {subtitle && (
                <p className="text-xs text-sky-300/80 hidden sm:block">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <span
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                connected
                  ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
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

            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-navy-800 border border-navy-700">
              <ShieldAlert className="w-4 h-4 text-sky-400" />
              <div className="text-left">
                <div className="text-xs font-semibold text-white leading-none">
                  {user?.name}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-sky-300 mt-0.5">
                  {user?.role}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-navy-800 hover:bg-red-600/20 hover:text-red-300 hover:border-red-500/40 border border-navy-700 text-xs font-semibold text-slate-200 transition"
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
            <aside className="hidden lg:flex flex-col w-64 shrink-0 bg-navy-900/60 border-r border-navy-800 p-4 gap-1.5">
              {sidebarItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                      active
                        ? 'bg-sky-500/15 text-sky-300 border border-sky-400/30 shadow-sm'
                        : 'text-slate-300 hover:bg-navy-800/70 hover:text-white border border-transparent'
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

            {/* Mobile Drawer */}
            {mobileMenuOpen && (
              <div className="fixed inset-0 z-50 lg:hidden flex">
                <div
                  className="fixed inset-0 bg-black/60"
                  onClick={() => setMobileMenuOpen(false)}
                />
                <aside className="relative w-64 bg-navy-900 border-r border-navy-800 p-4 flex flex-col gap-1.5 z-10">
                  <div className="flex items-center justify-between mb-3 pb-3 border-b border-navy-800">
                    <span className="font-bold text-white">Command Navigation</span>
                    <button
                      type="button"
                      onClick={() => setMobileMenuOpen(false)}
                      className="text-slate-400"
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
                        className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                          active
                            ? 'bg-sky-500/15 text-sky-300 border border-sky-400/30'
                            : 'text-slate-300 hover:bg-navy-800'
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
