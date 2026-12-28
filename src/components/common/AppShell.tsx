import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  FileBarChart2,
  History,
  Layers,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../../hooks/useAuth';
import { subscribeNotifications } from '../../services/firestore.service';
import {
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/audit.service';
import type { AppNotification } from '../../types/chit';
import { formatISTDateTime } from '../../utils/format';
import { BrandLogo } from './BrandLogo';

interface AppShellProps {
  title: string;
  children: ReactNode;
}

const DESKTOP_NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/schemes', label: 'Chit Schemes', icon: Layers },
  { to: '/completed', label: 'Completed Chits', icon: CheckCircle2 },
  { to: '/transactions', label: 'Transactions', icon: History },
  { to: '/reports', label: 'Reports & CSV', icon: FileBarChart2 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const MOBILE_NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/schemes', label: 'Chits', icon: Layers },
  { to: '/completed', label: 'Completed', icon: CheckCircle2 },
  { to: '/transactions', label: 'History', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell({ title, children }: AppShellProps) {
  const { admin, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    const unsub = subscribeNotifications(setNotifications);
    return unsub;
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkAllRead = async () => {
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
    if (unreadIds.length > 0) {
      await markAllNotificationsRead(unreadIds);
    }
  };

  const handleNotifClick = async (n: AppNotification) => {
    if (!n.read) {
      await markNotificationRead(n.id);
    }
    if (n.schemeId && n.batchId) {
      setNotifOpen(false);
      if (n.memberId) {
        navigate(`/schemes/${n.schemeId}/batches/${n.batchId}/members/${n.memberId}`);
      } else {
        navigate(`/schemes/${n.schemeId}/batches/${n.batchId}`);
      }
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Desktop 258px Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[258px] lg:fixed lg:inset-y-0 bg-white border-r border-[#e5ebf2] z-30">
        <div className="px-5 h-[90px] flex items-center border-b border-[#e5ebf2]">
          <BrandLogo />
        </div>

        {/* Admin profile card */}
        <div className="px-4 py-4 border-b border-[#e5ebf2]">
          <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#f4f7fb]">
            {admin?.photoURL ? (
              <img
                src={admin.photoURL}
                alt={admin.displayName}
                className="w-10 h-10 rounded-full object-cover border border-[#d8e3ef]"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-[#754426] text-white font-bold flex items-center justify-center">
                {admin?.displayName?.[0]?.toUpperCase() ?? 'A'}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-bold text-[#17395d] truncate">
                {admin?.displayName ?? 'Administrator'}
              </p>
              <p className="text-[11px] font-semibold text-[#71839a] truncate">
                Authorized Admin
              </p>
            </div>
          </div>
        </div>

        {/* Navigation items */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <p className="eyebrow-label px-3 mb-2">WORKSPACE</p>
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.to === '/'
                ? location.pathname === '/'
                : location.pathname.startsWith(item.to);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] font-bold transition-colors min-h-[44px] ${
                  isActive
                    ? 'bg-[#edf4fb] text-[#24588e]'
                    : 'text-[#435c77] hover:bg-[#f4f7fb] hover:text-[#17395d]'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Logout at bottom */}
        <div className="p-4 border-t border-[#e5ebf2]">
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-bold text-[#a43c36] bg-[#fff0ef] hover:bg-[#ffe3e1] transition-colors min-h-[44px] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[258px] flex flex-col min-w-0">
        {/* Desktop 90px Header / Mobile Sticky Header */}
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-[#e5ebf2] h-[68px] lg:h-[90px] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden">
              <BrandLogo compact />
            </div>
            <div className="min-w-0">
              <h1 className="page-heading truncate text-[19px] sm:text-[23px]">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#e7f6ef] text-[#24734d] text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Secure Admin Session</span>
            </div>

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              className="relative min-w-[44px] min-h-[44px] rounded-xl bg-[#f4f7fb] hover:bg-[#edf2f7] flex items-center justify-center text-[#17395d] transition-colors cursor-pointer"
              aria-label="Open notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#a43c36] text-white text-[10px] font-extrabold flex items-center justify-center">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('/settings')}
              className="lg:hidden min-w-[40px] min-h-[40px] rounded-full overflow-hidden border border-[#d8e3ef]"
              aria-label="Account settings"
            >
              {admin?.photoURL ? (
                <img
                  src={admin.photoURL}
                  alt={admin.displayName}
                  className="w-10 h-10 object-cover"
                />
              ) : (
                <div className="w-10 h-10 bg-[#754426] text-white font-bold flex items-center justify-center">
                  {admin?.displayName?.[0]?.toUpperCase() ?? 'A'}
                </div>
              )}
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 sm:py-6 safe-bottom max-w-[1360px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#e5ebf2] pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div className="grid grid-cols-5 h-[66px]">
          {MOBILE_NAV.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.to === '/'
                ? location.pathname === '/'
                : location.pathname.startsWith(item.to);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] text-[10.5px] font-bold transition-colors whitespace-nowrap ${
                  isActive ? 'text-[#754426]' : 'text-[#71839a]'
                }`}
              >
                <div
                  className={`px-2.5 py-1 rounded-full transition-colors ${
                    isActive ? 'bg-[#f5e9df]' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Notifications Drawer */}
      <AnimatePresence>
        {notifOpen && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setNotifOpen(false)}
              className="fixed inset-0 bg-[#17395d]/35 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl flex flex-col border-l border-[#e5ebf2]"
            >
              <div className="px-5 py-4 border-b border-[#e5ebf2] flex items-center justify-between">
                <div>
                  <p className="eyebrow-label">IN-APP ALERTS</p>
                  <h2 className="text-[18px] font-extrabold text-[#17395d]">
                    Notifications ({unreadCount} unread)
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-[12px] font-bold text-[#477bb8] hover:underline flex items-center gap-1 min-h-[40px] px-2"
                    >
                      <CheckCheck className="w-4 h-4" />
                      Mark all read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center hover:bg-[#edf2f7] text-[#71839a]"
                    aria-label="Close notifications"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {notifications.length === 0 ? (
                  <p className="text-center text-[13px] text-[#71839a] py-12">
                    No notifications yet. Activity alerts will appear here.
                  </p>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleNotifClick(n)}
                      className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                        n.read
                          ? 'bg-white border-[#e5ebf2] opacity-75'
                          : 'bg-[#f4f7fb] border-[#d8e3ef]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[13px] font-bold text-[#17395d]">
                          {n.title}
                        </p>
                        {!n.read && (
                          <span className="w-2 h-2 rounded-full bg-[#754426] mt-1.5 shrink-0" />
                        )}
                      </div>
                      <p className="text-[12px] text-[#435c77] mt-1 leading-relaxed">
                        {n.message}
                      </p>
                      <p className="text-[11px] text-[#71839a] mt-2">
                        {formatISTDateTime(n.createdAt)}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

