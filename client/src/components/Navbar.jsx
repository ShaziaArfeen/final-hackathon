import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Globe, LogOut, Menu, ShieldCheck, Wallet, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';

export function Navbar() {
  const { user, logout, lang, toggleLang, t } = useAuth();
  const { notifications, unreadCount, markAsRead, markAllRead, connected } = useSocket();
  const [bellOpen, setBellOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const dashboardPath =
    user?.role === 'Admin'
      ? '/admin'
      : user?.role === 'Provider'
        ? '/provider'
        : '/customer';

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-bold flex items-center justify-center shadow-sm">
            S
          </div>
          <div>
            <span className="text-lg font-bold text-slate-900 tracking-tight">{t.brand}</span>
            <span className="hidden sm:block text-[11px] text-slate-500 -mt-1">{t.tagline}</span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <Link to="/" className="hover:text-emerald-700 transition-colors">
            {t.browseServices}
          </Link>
          <Link to="/track" className="hover:text-emerald-700 transition-colors">
            {t.trackOrder}
          </Link>
          {user && (
            <Link to={dashboardPath} className="text-emerald-700 font-semibold hover:text-emerald-800">
              {user.role} {t.dashboard}
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          {/* Language toggle */}
          <button
            onClick={toggleLang}
            title="Switch English / Urdu"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 hover:bg-slate-50 text-slate-700"
          >
            <Globe className="w-3.5 h-3.5 text-emerald-600" />
            {lang === 'en' ? 'اردو' : 'EN'}
          </button>

          {user ? (
            <>
              {user.role === 'Customer' && (
                <Link
                  to="/customer"
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-semibold border border-emerald-200"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  PKR {Number(user.walletBalance || 0).toLocaleString()}
                </Link>
              )}

              {/* Notification Bell */}
              <div className="relative">
                <button
                  onClick={() => setBellOpen((o) => !o)}
                  className="relative p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {bellOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-50">
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-800">{t.notifications}</span>
                        <span
                          className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-500' : 'bg-amber-400'}`}
                          title={connected ? 'Socket.IO Connected' : 'Sync Mode'}
                        />
                      </div>
                      {unreadCount > 0 && (
                        <button
                          onClick={markAllRead}
                          className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          {t.markAllRead}
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <p className="p-4 text-xs text-slate-500 text-center">{t.noNotifications}</p>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n._id}
                            onClick={() => {
                              if (!n.read) markAsRead(n._id);
                              if (n.booking) {
                                setBellOpen(false);
                                navigate(`/bookings/${n.booking}`);
                              }
                            }}
                            className={`p-3 cursor-pointer hover:bg-slate-50 transition ${
                              !n.read ? 'bg-emerald-50/50' : ''
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-800">{n.title}</p>
                              {!n.read && <span className="w-2 h-2 rounded-full bg-emerald-600 mt-1 shrink-0" />}
                            </div>
                            <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                            <p className="text-[10px] text-slate-400 mt-1">
                              {new Date(n.createdAt).toLocaleString()}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200">
                <div className="text-right">
                  <p className="text-xs font-semibold text-slate-800 leading-tight">{user.fullName}</p>
                  <p className="text-[10px] text-emerald-700 font-medium flex items-center justify-end gap-0.5">
                    <ShieldCheck className="w-3 h-3" /> {user.role}
                  </p>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition"
                  title={t.logout}
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                to="/login"
                className="px-3.5 py-1.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                {t.login}
              </Link>
              <Link
                to="/register"
                className="px-3.5 py-1.5 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm"
              >
                {t.register}
              </Link>
            </div>
          )}

          <button
            onClick={() => setMobileOpen((m) => !m)}
            className="md:hidden p-2 rounded-lg border border-slate-200 text-slate-700"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-2 text-sm">
          <Link to="/" onClick={() => setMobileOpen(false)} className="block py-1.5 text-slate-700">
            {t.browseServices}
          </Link>
          <Link to="/track" onClick={() => setMobileOpen(false)} className="block py-1.5 text-slate-700">
            {t.trackOrder}
          </Link>
          {user ? (
            <>
              <Link
                to={dashboardPath}
                onClick={() => setMobileOpen(false)}
                className="block py-1.5 font-semibold text-emerald-700"
              >
                {user.role} {t.dashboard}
              </Link>
              <button
                onClick={() => {
                  setMobileOpen(false);
                  handleLogout();
                }}
                className="block py-1.5 text-rose-600 font-medium"
              >
                {t.logout}
              </button>
            </>
          ) : (
            <div className="flex gap-2 pt-2">
              <Link
                to="/login"
                onClick={() => setMobileOpen(false)}
                className="flex-1 text-center py-2 rounded-lg border border-slate-200"
              >
                {t.login}
              </Link>
              <Link
                to="/register"
                onClick={() => setMobileOpen(false)}
                className="flex-1 text-center py-2 rounded-lg bg-emerald-600 text-white font-semibold"
              >
                {t.register}
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
