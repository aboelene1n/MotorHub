import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, History } from 'lucide-react';
import {
  readRecentlyViewed,
  clearRecentlyViewed,
  recentlyViewedEvent,
} from '../services/recentlyViewed';
import VehicleCard from './VehicleCard';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
export default function RecentlyViewed() {
  const { user } = useAuth(),
    [ids, setIds] = useState(readRecentlyViewed),
    [vehicles, setVehicles] = useState([]),
    row = useRef();
  useEffect(() => {
    const update = () => setIds(readRecentlyViewed());
    window.addEventListener('storage', update);
    window.addEventListener(recentlyViewedEvent, update);
    return () => {
      window.removeEventListener('storage', update);
      window.removeEventListener(recentlyViewedEvent, update);
    };
  }, []);
  useEffect(() => {
    const c = new AbortController();
    if (!ids.length) {
      setVehicles([]);
      return () => c.abort();
    }
    Promise.allSettled(ids.map(({ id }) => api.get('/vehicles/' + id, { signal: c.signal }))).then(
      (results) => {
        if (!c.signal.aborted)
          setVehicles(results.filter((r) => r.status === 'fulfilled').map((r) => r.value.data));
      },
    );
    return () => c.abort();
  }, [ids, user?.id]);
  if (!vehicles.length) return null;
  const scroll = (direction) =>
    row.current?.scrollBy({
      left:
        direction *
        (getComputedStyle(row.current).direction === 'rtl' ? -1 : 1) *
        (row.current.clientWidth * 0.85),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  return (
    <section className="container recently-viewed">
      <header>
        <div>
          <span className="eyebrow red">
            <History size={13} />
            PICK UP WHERE YOU LEFT OFF
          </span>
          <h2>Recently viewed</h2>
          <p>Cars you explored on this browser.</p>
        </div>
        <div>
          <button className="text-button" onClick={clearRecentlyViewed}>
            Clear history
          </button>
          <button
            className="recent-scroll"
            aria-label="Previous recently viewed vehicles"
            onClick={() => scroll(-1)}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            className="recent-scroll"
            aria-label="Next recently viewed vehicles"
            onClick={() => scroll(1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </header>
      <div ref={row} className="recently-viewed-row">
        {vehicles.map((v) => (
          <VehicleCard key={v._id} vehicle={v} />
        ))}
      </div>
    </section>
  );
}
