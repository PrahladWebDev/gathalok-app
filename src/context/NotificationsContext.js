import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import api from '../api/client';
import { useAuth } from './AuthContext';
import { registerPush, setAppBadge, Notifications } from '../utils/pushNotifications';

// The unread count shown on the Profile tab and the Notifications row, and
// the glue for phone push: register after sign-in, refresh the count when a
// push arrives or the app comes back, and open the right screen on tap.
const Ctx = createContext({ unread: 0, refreshUnread: () => {}, setUnread: () => {} });

export function NotificationsProvider({ children }) {
  const { user } = useAuth();
  const [unread, setUnreadState] = useState(0);
  const userId = user?._id;
  const busy = useRef(false);

  const setUnread = useCallback((n) => { setUnreadState(n); setAppBadge(n); }, []);

  const refreshUnread = useCallback(async () => {
    if (!userId || busy.current) return;
    busy.current = true;
    try {
      const { data } = await api.get('/notifications', { params: { limit: 1 } });
      setUnread(data.unreadCount || 0);
    } catch { /* keep the last count */ }
    busy.current = false;
  }, [userId, setUnread]);

  // Signed in: count now, register push (asks for permission once), refresh on resume.
  useEffect(() => {
    if (!userId) { setUnread(0); return undefined; }
    refreshUnread();
    registerPush({ ask: true });
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refreshUnread(); });
    const timer = setInterval(refreshUnread, 90 * 1000);
    return () => { sub.remove(); clearInterval(timer); };
  }, [userId, refreshUnread, setUnread]);

  // A push arrived or was tapped → bump the count. (Opening the right screen on
  // tap is done by the navigator's linking config, see AppNavigator.js.)
  useEffect(() => {
    const received = Notifications.addNotificationReceivedListener(() => refreshUnread());
    const tapped = Notifications.addNotificationResponseReceivedListener(() => refreshUnread());
    return () => { received.remove(); tapped.remove(); };
  }, [refreshUnread]);

  return <Ctx.Provider value={{ unread, refreshUnread, setUnread }}>{children}</Ctx.Provider>;
}

export const useNotifications = () => useContext(Ctx);
