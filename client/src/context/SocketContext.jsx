import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import api from '../api/axios.js';
import { useAuth } from './AuthContext.jsx';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { token, user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toasts, setToasts] = useState([]);
  const [lastBookingEvent, setLastBookingEvent] = useState(null);
  const socketRef = useRef(null);

  const pushToast = useCallback((toast) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [{ id, ...toast }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (!token) return;
    try {
      const { data } = await api.get('/notifications');
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // Ignore transient errors
    }
  }, [token]);

  useEffect(() => {
    if (!token || !user) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocket(null);
      setConnected(false);
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    fetchNotifications();

    const explicitSocketUrl = import.meta.env.VITE_SOCKET_URL?.trim();
    const isLocalHost =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

    let s = null;
    if (explicitSocketUrl || isLocalHost) {
      s = io(explicitSocketUrl || undefined, {
        auth: { token },
        transports: ['websocket', 'polling'],
        reconnectionAttempts: 5
      });

      s.on('connect', () => setConnected(true));
      s.on('disconnect', () => setConnected(false));
      s.on('connect_error', () => setConnected(false));

      s.on('notification:new', ({ notification, unreadCount: count }) => {
        if (notification) {
          setNotifications((prev) => [notification, ...prev.filter((n) => n._id !== notification._id)]);
          pushToast({
            title: notification.title,
            message: notification.message,
            type: 'info'
          });
        }
        if (typeof count === 'number') setUnreadCount(count);
      });

      s.on('booking:status_changed', (payload) => {
        setLastBookingEvent({ ...payload, receivedAt: Date.now() });
      });

      s.on('booking:new_job', (payload) => {
        setLastBookingEvent({ ...payload, isNewJob: true, receivedAt: Date.now() });
        pushToast({
          title: `New Job Alert: ${payload.trackingNumber}`,
          message: `${payload.serviceName} in ${payload.area} (PKR ${payload.quotedPricePkr})`,
          type: 'success'
        });
      });

      socketRef.current = s;
      setSocket(s);
    }

    // Fallback polling when running on serverless without persistent WebSockets
    const pollInterval = setInterval(() => {
      if (!s || !s.connected) {
        fetchNotifications();
      }
    }, 6000);

    return () => {
      clearInterval(pollInterval);
      if (s) {
        s.disconnect();
      }
      socketRef.current = null;
    };
  }, [token, user, fetchNotifications, pushToast]);

  const markAsRead = async (id) => {
    const { data } = await api.patch(`/notifications/${id}/read`);
    setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
    setUnreadCount(data.unreadCount);
  };

  const markAllRead = async () => {
    await api.patch('/notifications/read-all');
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
  };

  const dismissToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <SocketContext.Provider
      value={{
        socket,
        connected,
        notifications,
        unreadCount,
        fetchNotifications,
        markAsRead,
        markAllRead,
        toasts,
        pushToast,
        dismissToast,
        lastBookingEvent
      }}
    >
      {children}
      {/* Live Toast Container */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm no-print">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="bg-slate-900 text-white px-4 py-3 rounded-xl shadow-xl border border-emerald-500/40 flex items-start justify-between gap-3"
          >
            <div>
              <p className="text-sm font-semibold text-emerald-300">{toast.title}</p>
              <p className="text-xs text-slate-200 mt-0.5">{toast.message}</p>
            </div>
            <button
              onClick={() => dismissToast(toast.id)}
              className="text-slate-400 hover:text-white text-xs font-bold"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
