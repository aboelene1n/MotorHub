import useSmoothNavigate from '../hooks/useSmoothNavigate';
import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Heart, LoaderCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';
import { useToast } from '../context/ToastContext';
export default function FavoriteButton({ vehicleId, className = 'favorite-button' }) {
  const { user } = useAuth(),
    { favorites, loading, error: loadError, toggle, reload } = useFavorites(),
    navigate = useSmoothNavigate(),
    location = useLocation(),
    notify = useToast();
  const [busy, setBusy] = useState(false),
    [preview, setPreview] = useState(null);
  const saved = favorites.some((f) => f.vehicle._id === vehicleId),
    visible = preview ?? saved;
  async function click() {
    if (!user) {
      notify('Sign in to save your favorite vehicles.', 'info');
      navigate('/login', { state: { from: location.pathname + location.search } });
      return;
    }
    if (loadError) {
      await reload();
      return;
    }
    setBusy(true);
    setPreview(!saved);
    try {
      await toggle(vehicleId);
      notify(saved ? 'Removed from favorites.' : 'Saved to your favorites.');
    } catch (e) {
      notify(e.response?.data?.message || 'Couldn’t update favorites. Please try again.', 'error');
    } finally {
      setBusy(false);
      setPreview(null);
    }
  }
  return (
    <button
      type="button"
      className={className}
      onClick={click}
      disabled={busy || loading}
      aria-busy={busy}
      aria-label={visible ? 'Remove from favorites' : 'Add to favorites'}
      aria-pressed={visible}
      title={
        loadError ? 'Retry loading favorites' : visible ? 'Remove from favorites' : 'Save vehicle'
      }
    >
      {busy ? (
        <LoaderCircle size={18} className="button-spinner" />
      ) : (
        <Heart size={18} fill={visible ? 'currentColor' : 'none'} />
      )}
    </button>
  );
}
