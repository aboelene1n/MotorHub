import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import api from '../services/api';
import { useAuth } from './AuthContext';
const Context = createContext();
export function NotificationsProvider({ children }) {
  const { user } = useAuth(),
    [unread, setUnread] = useState(0),
    epoch = useRef(0);
  const refresh = useCallback(async () => {
    if (!user) return;
    const version = epoch.current;
    try {
      const { data } = await api.get('/notifications', { params: { limit: 1 } });
      if (version === epoch.current) setUnread(data.unread);
    } catch {
      /* Optional background work is retried by the next refresh. */
    }
  }, [user?.id]);
  useEffect(() => {
    epoch.current++;
    setUnread(0);
    if (!user) return;
    refresh();
    const update = () => {
      if (!document.hidden) refresh();
    };
    const timer = setInterval(update, 20000);
    window.addEventListener('focus', update);
    window.addEventListener('motorhub:activity', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      epoch.current++;
      clearInterval(timer);
      window.removeEventListener('focus', update);
      window.removeEventListener('motorhub:activity', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [user?.id, refresh]);
  return <Context.Provider value={{ unread, refresh }}>{children}</Context.Provider>;
}
export const useNotifications = () => useContext(Context);
