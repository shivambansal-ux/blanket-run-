import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { API_BASE, api, getToken } from '../lib/api.js';
import { useAuth } from './AuthContext.jsx';
import { useToast } from './ToastContext.jsx';

const RealtimeContext = createContext(null);

export function RealtimeProvider({ children }) {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const [connected, setConnected] = useState(false);
  const [tick, setTick] = useState({ dashboard: 0, inventory: 0, shelter: 0, pickup: 0, notification: 0 });
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const data = await api.get('/notifications');
      setNotifications(data.notifications || []);
      setUnreadCount(data.unread_count || 0);
    } catch {
      // Ignore transient errors
    }
  }, [user]);

  const markRead = useCallback(async (id) => {
    await api.patch(`/notifications/${id}/read`);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
  }, []);

  const markAllRead = useCallback(async () => {
    await api.post('/notifications/mark-all-read');
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
  }, []);

  useEffect(() => {
    if (!user) {
      setConnected(false);
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    loadNotifications();
    const token = getToken();
    if (!token) return;

    const es = new EventSource(`${API_BASE}/stream/events?token=${encodeURIComponent(token)}`);

    es.addEventListener('connected', () => setConnected(true));

    es.addEventListener('dashboard_updated', () => {
      setTick((t) => ({ ...t, dashboard: t.dashboard + 1 }));
    });

    es.addEventListener('inventory_updated', () => {
      setTick((t) => ({ ...t, inventory: t.inventory + 1, dashboard: t.dashboard + 1 }));
    });

    es.addEventListener('shelter_updated', () => {
      setTick((t) => ({ ...t, shelter: t.shelter + 1, dashboard: t.dashboard + 1, pickup: t.pickup + 1 }));
    });

    es.addEventListener('pickup_updated', () => {
      setTick((t) => ({ ...t, pickup: t.pickup + 1, dashboard: t.dashboard + 1 }));
    });

    es.addEventListener('notification', (e) => {
      try {
        const notif = JSON.parse(e.data);
        setNotifications((prev) => {
          if (prev.some((x) => x.id === notif.id)) return prev;
          return [{ ...notif, is_read: false }, ...prev].slice(0, 40);
        });
        setUnreadCount((c) => c + 1);
        setTick((t) => ({ ...t, notification: t.notification + 1 }));

        const toastType = notif.type === 'conflict'
          ? 'conflict'
          : notif.type === 'shelter_change' || notif.type === 'warning' || notif.type === 'urgent'
            ? 'warning'
            : notif.type === 'success'
              ? 'success'
              : 'info';

        pushToast({ type: toastType, title: notif.title, message: notif.message });
      } catch {
        // ignore malformed event
      }
    });

    es.onerror = () => {
      setConnected(false);
    };

    return () => {
      es.close();
      setConnected(false);
    };
  }, [user, loadNotifications, pushToast]);

  return (
    <RealtimeContext.Provider value={{ connected, tick, notifications, unreadCount, loadNotifications, markRead, markAllRead }}>
      {children}
    </RealtimeContext.Provider>
  );
}

export function useRealtime() {
  const ctx = useContext(RealtimeContext);
  if (!ctx) throw new Error('useRealtime must be used within RealtimeProvider');
  return ctx;
}
