import RecentlyViewed from '../components/RecentlyViewed';
import HeroVideo from '../components/HeroVideo';
import useSmoothNavigate from '../hooks/useSmoothNavigate';
import SmoothLink from '../components/SmoothLink';
import useVehicles from '../hooks/useVehicles';
import { useState } from 'react';
import { Search, ShieldCheck, Headphones, BadgeCheck } from 'lucide-react';
import VehicleCard from '../components/VehicleCard';

export default function Home() {
  const navigate = useSmoothNavigate();
  const [search, setSearch] = useState('');
  const [listingType, setListingType] = useState('');
  const { rows: vehicles, loading, error } = useVehicles({ limit: 6 });

  const handleSearch = (event) => {
    event.preventDefault();
    const query = new URLSearchParams();
    if (search.trim()) query.set('search', search.trim());
    navigate(
      (listingType === 'Rent' ? '/rentals' : '/cars') +
        (query.toString() ? '?' + query.toString() : ''),
    );
  };

  return (
    <>
      <section className="hero">
        <HeroVideo />
        <div className="hero-overlay">
          <div className="container hero-content">
            <span className="eyebrow">YOUR JOURNEY STARTS HERE</span>

            <h1>
              Find Your
              <br />
              <span>Perfect Drive.</span>
            </h1>

            <p>
              Discover premium vehicles, compare prices, and find your next car or rental with
              MotorHub.
            </p>

            <form className="search-panel" onSubmit={handleSearch}>
              <div className="search-field">
                <label htmlFor="home-listing-type">I’m looking for</label>

                <select
                  id="home-listing-type"
                  value={listingType}
                  onChange={(e) => setListingType(e.target.value)}
                >
                  <option value="">Cars for sale</option>
                  <option value="Rent">Cars for rent</option>
                </select>
              </div>

              <div className="search-field search-keyword">
                <label htmlFor="home-search">Search vehicles</label>

                <input
                  id="home-search"
                  type="text"
                  placeholder="BMW, Mercedes, Toyota..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <button className="btn btn-primary search-button">
                <Search size={18} />
                Search Cars
              </button>
            </form>
          </div>
        </div>
      </section>

      <section className="container benefits">
        <div>
          <ShieldCheck size={28} />
          <span>
            <strong>Secure Platform</strong>
            <small>Protected accounts</small>
          </span>
        </div>

        <div>
          <BadgeCheck size={28} />
          <span>
            <strong>Quality Listings</strong>
            <small>Detailed vehicle information</small>
          </span>
        </div>

        <div>
          <Headphones size={28} />
          <span>
            <strong>Easy Experience</strong>
            <small>Simple booking process</small>
          </span>
        </div>
      </section>

      <section className="container featured-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow red">EXPLORE MOTORHUB</span>
            <h2>Featured Vehicles</h2>
            <p>Discover some of the latest vehicles on our marketplace.</p>
          </div>

          <SmoothLink to="/cars" className="details-link">
            View All Vehicles →
          </SmoothLink>
        </div>

        {loading && !vehicles.length && (
          <div className="vehicle-grid" aria-label="Loading vehicles">
            {[0, 1, 2].map((i) => (
              <div className="vehicle-skeleton" key={i} aria-hidden="true">
                <div />
                <span />
                <span />
              </div>
            ))}
          </div>
        )}

        {error && <p className="error-message">{error}</p>}

        {!loading && !error && vehicles.length === 0 && (
          <div className="empty-state">
            <h3>No vehicles found yet</h3>
            <p>New listings will appear here when sellers publish their cars.</p>
          </div>
        )}

        {vehicles.length > 0 && (
          <div className="vehicle-grid">
            {vehicles.slice(0, 6).map((vehicle) => (
              <VehicleCard key={vehicle._id} vehicle={vehicle} />
            ))}
          </div>
        )}
      </section>

      <RecentlyViewed />
      <section className="sell-banner container">
        <div>
          <span className="eyebrow">SELL WITH MOTORHUB</span>
          <h2>Ready to sell your car?</h2>
          <p>Reach potential buyers and publish your vehicle listing.</p>
        </div>

        <SmoothLink to="/sell" className="btn btn-light">
          List Your Car →
        </SmoothLink>
      </section>
    </>
  );
}
