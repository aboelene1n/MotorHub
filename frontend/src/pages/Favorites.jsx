import SmoothLink from '../components/SmoothLink';
import { useFavorites } from '../context/FavoritesContext';
import VehicleCard from '../components/VehicleCard';
export default function Favorites() {
  const { favorites, loading, error, reload } = useFavorites();
  return (
    <main className="container workspace">
      <div className="section-heading">
        <div>
          <span className="eyebrow red">YOUR SHORTLIST</span>
          <h1>Saved vehicles</h1>
          <p>{favorites.length} vehicles to come back to.</p>
        </div>
        <SmoothLink className="btn btn-secondary" to="/cars">
          Browse cars
        </SmoothLink>
      </div>
      {loading && <p role="status">Loading saved vehicles…</p>}
      {error && (
        <div className="notice error" role="alert">
          {error} <button onClick={reload}>Retry</button>
        </div>
      )}
      {!loading && !error && !favorites.length && (
        <div className="empty-state">
          <h2>Your next drive is out there.</h2>
          <p>Tap the heart on a listing to save it here.</p>
        </div>
      )}
      <div className="vehicle-grid">
        {favorites.map((f) => (
          <VehicleCard key={f._id} vehicle={f.vehicle} />
        ))}
      </div>
    </main>
  );
}
