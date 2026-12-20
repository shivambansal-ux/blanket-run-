import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  Bell,
  Boxes,
  Building2,
  CheckCheck,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  PackageCheck,
  Radio,
  ShieldAlert,
  Users,
  X,
  Zap
} from 'lucide-react';
import { BrandLogo } from './BrandLogo.jsx';
import { SampleDataBanner } from './ui/SampleDataBanner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { formatRelativeTime, getInitials, roleLabel } from '../lib/utils.js';

export function AppLayout({ children, title, subtitle }) {
  const { user, logout, serverMode } = useAuth();
  const { connected, notifications, unreadCount, markRead, markAllRead } = useRealtime();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const navItems = [
    { to: '/dashboard', label: 'Admin Dashboard', icon: LayoutDashboard, roles: ['admin'] },
    { to: '/volunteer', label: 'Volunteer Hub', icon: PackageCheck, roles: ['volunteer', 'admin'] },
    { to: '/shelter-portal', label: 'Shelter Portal', icon: Building2, roles: ['shelter_manager', 'admin'] },
    { to: '/inventory', label: 'Inventory', icon: Boxes, roles: ['admin', 'volunteer', 'shelter_manager'] },
    { to: '/shelters', label: 'Shelter Needs', icon: ShieldAlert, roles: ['admin', 'volunteer', 'shelter_manager'] },
    { to: '/map', label: 'Live Map & Routes', icon: MapPin, roles: ['admin', 'volunteer', 'shelter_manager'] },
    { to: '/smart-lab', label: 'Smart Lock Lab', icon: Zap, roles: ['admin', 'volunteer', 'shelter_manager'] },
    { to: '/history', label: 'Audit History', icon: History, roles: ['admin', 'volunteer', 'shelter_manager'] },
    { to: '/users', label: 'Users & Roles', icon: Users, roles: ['admin'] }
  ].filter((item) => item.roles.includes(user?.role));

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col">
      <div className="px-5 py-5 border-b border-slate-800/70 flex items-center justify-between">
        <button onClick={() => navigate('/')} className="text-left focus:outline-none">
          <BrandLogo />
        </button>
        <button
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-blue-600/25 to-teal-500/15 text-white border border-blue-500/35 shadow-[0_0_20px_rgba(59,130,246,0.12)]'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100 border border-transparent'
                }`
              }
            >
              <Icon className="h-4.5 w-4.5 shrink-0" />
              <span className="truncate">{item.label}</span>
              {item.to === '/smart-lab' && (
                <span className="ml-auto rounded-md bg-orange-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-orange-300 border border-orange-500/30">
                  Live
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Engine Status Pill */}
      <div className="mx-3 mb-3 rounded-xl border border-slate-800/80 bg-[#070E1C]/80 p-3">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
          <Radio className={`h-3.5 w-3.5 ${connected ? 'text-emerald-400 animate-pulse' : 'text-amber-400'}`} />
          <span>{connected ? 'Realtime Sync Active' : 'Reconnecting...'}</span>
        </div>
        <p className="mt-1 text-[10px] text-slate-500 font-mono">
          {serverMode.mode === 'supabase' ? 'Supabase + Postgres RPC' : 'ACID SQLite + SSE Stream'}
        </p>
      </div>

      {/* User Footer */}
      <div className="border-t border-slate-800/70 p-3">
        <div className="flex items-center gap-3 rounded-xl bg-slate-900/60 p-2.5 border border-slate-800/60">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
            style={{ backgroundColor: user?.avatar_color || '#3B82F6' }}
          >
            {getInitials(user?.full_name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{user?.full_name}</p>
            <p className="truncate text-[11px] text-sky-400 font-medium">{roleLabel(user?.role)}</p>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/15 hover:text-red-300 transition-colors"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#060B16] ambient-bg flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-800/70 bg-[#080F1E]/85 backdrop-blur-xl z-40">
        <SidebarContent />
      </aside>

      {/* Mobile Sidebar */}
      <AnimatePresence>
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative z-10 w-64 bg-[#080F1E] border-r border-slate-800 h-full"
            >
              <SidebarContent />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 border-b border-slate-800/70 bg-[#060B16]/80 backdrop-blur-xl px-4 sm:px-6 py-3.5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden rounded-xl border border-slate-700/60 bg-slate-900/70 p-2 text-slate-300 hover:text-white"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate font-display text-lg sm:text-xl font-bold text-white tracking-tight">
                  {title}
                </h1>
                {subtitle && <p className="truncate text-xs text-slate-400">{subtitle}</p>}
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="hidden sm:block">
                <SampleDataBanner compact />
              </div>

              <button
                onClick={() => navigate('/map')}
                className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-slate-700/60 bg-slate-900/60 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-teal-500/40 hover:text-white transition-all"
              >
                <Activity className="h-3.5 w-3.5 text-teal-400" />
                Live Map
              </button>

              {/* Notification Bell */}
              <div className="relative">
                <button
                  onClick={() => setNotifOpen((o) => !o)}
                  className="relative rounded-xl border border-slate-700/60 bg-slate-900/70 p-2 text-slate-300 hover:border-blue-500/40 hover:text-white transition-all"
                  aria-label="Notifications"
                >
                  <Bell className="h-5 w-5" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-orange-500 px-1 text-[10px] font-bold text-white shadow-lg">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                <AnimatePresence>
                  {notifOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                      <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.96 }}
                        className="absolute right-0 mt-2.5 z-50 w-[min(92vw,370px)] glass-card border-slate-700/60 bg-[#0B1325]/95 overflow-hidden shadow-2xl"
                      >
                        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
                          <span className="font-display text-sm font-bold text-white">Live Notifications</span>
                          {unreadCount > 0 && (
                            <button
                              onClick={markAllRead}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-400 hover:text-sky-300"
                            >
                              <CheckCheck className="h-3.5 w-3.5" />
                              Mark all read
                            </button>
                          )}
                        </div>
                        <div className="max-h-96 overflow-y-auto divide-y divide-slate-800/60">
                          {notifications.length === 0 ? (
                            <div className="p-6 text-center text-xs text-slate-400">No notifications yet.</div>
                          ) : (
                            notifications.map((n) => (
                              <button
                                key={n.id}
                                onClick={() => markRead(n.id)}
                                className={`w-full text-left px-4 py-3 hover:bg-slate-800/50 transition-colors ${!n.is_read ? 'bg-blue-500/5' : ''}`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <p className={`text-xs font-semibold ${
                                    n.type === 'conflict' ? 'text-red-300'
                                      : n.type === 'shelter_change' || n.type === 'urgent' ? 'text-orange-300'
                                        : n.type === 'success' ? 'text-emerald-300'
                                          : 'text-white'
                                  }`}>
                                    {n.title}
                                  </p>
                                  {!n.is_read && <span className="mt-1 h-2 w-2 rounded-full bg-sky-400 shrink-0" />}
                                </div>
                                <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">{n.message}</p>
                                <p className="mt-1.5 text-[10px] text-slate-500">{formatRelativeTime(n.created_at)}</p>
                              </button>
                            ))
                          )}
                        </div>
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
