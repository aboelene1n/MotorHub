import { createContext, useContext, useEffect, useRef, useState } from 'react';
import api from '../services/api';
import { useAuth } from './AuthContext';
const Context = createContext();
export function FavoritesProvider({ children }) {
  const { user } = useAuth();
  const [favorites, setFavorites] = useState([]),
    [loading, setLoading] = useState(false),
    [error, setError] = useState('');
  const pending = useRef(new Set()),
    epoch = useRef(0);
  const reload = async () => {
    if (!user) return;
    const version = epoch.current;
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/favorites');
      if (version === epoch.current) setFavorites(data.filter((f) => f.vehicle));
    } catch (e) {
      if (version === epoch.current)
        setError(e.response?.data?.message || 'Unable to load saved vehicles.');
    } finally {
      if (version === epoch.current) setLoading(false);
    }
  };
  useEffect(() => {
    epoch.current++;
    setFavorites([]);
    setError('');
    pending.current.clear();
    if (user) reload();
    else setLoading(false);
    return () => {
      epoch.current++;
    };
  }, [user?.id]);
  const toggle = async (id) => {
    if (!user) throw new Error('Please sign in to save vehicles.');
    if (pending.current.has(id)) return;
    const version = epoch.current;
    pending.current.add(id);
    try {
      if (favorites.some((f) => f.vehicle._id === id)) {
        await api.delete('/favorites/' + id);
        if (version === epoch.current) setFavorites((fs) => fs.filter((f) => f.vehicle._id !== id));
      } else {
        await api.post('/favorites', { vehicleId: id });
        await reload();
      }
    } finally {
      pending.current.delete(id);
    }
  };
  return (
    <Context.Provider value={{ favorites, loading, error, reload, toggle }}>
      {children}
    </Context.Provider>
  );
}
export const useFavorites = () => useContext(Context);
