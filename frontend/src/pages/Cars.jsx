import { formatPrice } from '../services/vehicleCatalog';
import Pagination from '../components/Pagination';
import SmoothLink from '../components/SmoothLink';
import useVehicles from '../hooks/useVehicles';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X, ArrowRight } from 'lucide-react';
import VehicleCard from '../components/VehicleCard';
import { filterKeys, filterLabels } from '../services/filters';
export default function Cars({ listingType = '' }) {
  const [params, setParams] = useSearchParams();
  const queryString = params.toString(),
    term = params.get('search') || '';
  const [search, setSearch] = useState(term),
    [retry, setRetry] = useState(0);
  useEffect(() => setSearch(term), [term]);
  const filters = Object.fromEntries(
    ['search', 'sort', 'page', ...filterKeys]
      .filter((k) => params.get(k))
      .map((k) => [k, params.get(k)]),
  );
  const {
    rows,
    count = 0,
    page = 1,
    totalPages = 0,
    loading,
    loaded,
    error,
  } = useVehicles({ ...filters, listingType: listingType || undefined }, retry);
  const active = filterKeys.filter((k) => params.get(k));
  const base = listingType === 'Rent' ? '/rentals' : '/cars';
  const remove = (k) => {
    const next = new URLSearchParams(params);
    next.delete(k);
    next.delete('page');
    setParams(next);
  };
  function submit(e) {
    e.preventDefault();
    const next = new URLSearchParams(params);
    if (search.trim()) next.set('search', search.trim());
    else next.delete('search');
    next.delete('page');
    setParams(next);
  }
  return (
    <main className="container workspace collection-page">
      <header className="collection-heading">
        <div>
          <span className="eyebrow">THE MOTORHUB COLLECTION</span>
          <h1>{listingType === 'Rent' ? 'Find your next escape.' : 'Find your perfect drive.'}</h1>
          <p>
            {listingType === 'Rent'
              ? 'Find a drive for wherever life takes you.'
              : 'Explore cars for sale, all in one place.'}
          </p>
        </div>
        <span className="collection-index">
          {listingType === 'Rent' ? '02 / RENT' : '01 / BUY'}
        </span>
      </header>
      <div className="browse-toolbar">
        <form className="quick-search" onSubmit={submit} role="search">
          <Search size={19} aria-hidden="true" />
          <input
            aria-label="Search vehicles"
            name="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search a brand or model"
          />
          <button className="btn btn-primary" type="submit">
            Search <ArrowRight size={16} />
          </button>
        </form>
        <SmoothLink
          className="filter-link"
          to={`${base}/filters${queryString ? '?' + queryString : ''}`}
        >
          <SlidersHorizontal size={18} />
          Filters{active.length > 0 && <span className="filter-count">{active.length}</span>}
        </SmoothLink>
      </div>
      {(active.length > 0 || term) && (
        <div className="active-filters" aria-label="Applied filters">
          {term && (
            <button onClick={() => remove('search')}>
              “{term}” <X size={13} />
              <span className="sr-only">Remove search</span>
            </button>
          )}
          {active.map((k) => (
            <button key={k} onClick={() => remove(k)}>
              {filterLabels[k]}: {k.endsWith('Price') ? formatPrice(params.get(k)) : params.get(k)}{' '}
              <X size={13} />
              <span className="sr-only">Remove {filterLabels[k]}</span>
            </button>
          ))}
          <button className="clear-filters" onClick={() => setParams({})}>
            Clear all
          </button>
        </div>
      )}
      <div className="collection-meta">
        <p role="status" aria-live="polite">
          {loading
            ? 'Finding your next drive…'
            : error
              ? 'Collection unavailable'
              : `${count} ${count === 1 ? 'vehicle' : 'vehicles'} to discover`}
        </p>
        <label className="sort-control">
          Sort by
          <select
            aria-label="Sort vehicles"
            value={params.get('sort') || 'newest'}
            onChange={(e) => {
              const next = new URLSearchParams(params);
              next.set('sort', e.target.value);
              next.delete('page');
              setParams(next);
            }}
          >
            <option value="newest">Recently listed</option>
            <option value="oldest">Oldest first</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
            <option value="year_desc">Newest year</option>
            <option value="mileage_asc">Lowest mileage</option>
          </select>
        </label>
      </div>
      {error ? (
        <div className="empty-state" role="alert">
          <h2>Let’s try that again.</h2>
          <p>{error}</p>
          <button className="btn btn-secondary" onClick={() => setRetry((v) => v + 1)}>
            Retry
          </button>
        </div>
      ) : loading && !loaded ? (
        <div className="vehicle-grid" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div className="vehicle-skeleton" key={i}>
              <div />
              <span />
              <span />
            </div>
          ))}
        </div>
      ) : (
        <div
          aria-busy={loading}
          className={loading ? 'collection-results is-updating' : 'collection-results'}
        >
          {!rows.length ? (
            <div className="empty-state">
              <span className="eyebrow">A LITTLE FURTHER AFIELD</span>
              <h2>Your perfect drive is still out there.</h2>
              <p>Try another model or give your filters a little more room.</p>
              <button className="btn btn-secondary" onClick={() => setParams({})}>
                Clear search
              </button>
            </div>
          ) : (
            <div className="vehicle-grid">
              {rows.map((v) => (
                <VehicleCard key={v._id} vehicle={v} />
              ))}
            </div>
          )}
        </div>
      )}
      {!error && (
        <Pagination
          page={page}
          totalPages={totalPages}
          onChange={(n) => {
            const next = new URLSearchParams(params);
            next.set('page', String(n));
            setParams(next);
            document.querySelector('.browse-toolbar')?.scrollIntoView({
              block: 'start',
              behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                ? 'instant'
                : 'smooth',
            });
          }}
        />
      )}
    </main>
  );
}
