import ListingManagement from '../components/ListingManagement';
import ImageLightbox from '../components/ImageLightbox';
import { rememberVehicle } from '../services/recentlyViewed';
import { getBrowsePosition } from '../services/browsePosition';
import { Expand } from 'lucide-react';
import ListingContact from '../components/ListingContact';
import RentalDatePicker from '../components/RentalDatePicker';
import SmoothLink from '../components/SmoothLink';
import { imageUrl } from '../services/images';
import { useEffect, useState } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import FavoriteButton from '../components/FavoriteButton';
import api from '../services/api';
export default function VehicleDetails() {
  const { id } = useParams(),
    { user } = useAuth(),
    location = useLocation();
  const [vehicle, setVehicle] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [photo, setPhoto] = useState(0),
    [lightbox, setLightbox] = useState(false),
    [dates, setDates] = useState({ startDate: '', endDate: '' }),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [bookingError, setBookingError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setPhoto(0);
    setNotice('');
    setBookingError('');
    setDates(location.state?.rentalDates || { startDate: '', endDate: '' });
    api
      .get('/vehicles/' + id)
      .then((r) => {
        if (active) {
          setVehicle(r.data);
          rememberVehicle(r.data._id);
        }
      })
      .catch((e) => {
        if (active) setError(e.response?.data?.message || 'Unable to load vehicle.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);
  if (loading)
    return (
      <main className="container workspace">
        <p role="status">Loading vehicle…</p>
      </main>
    );
  if (error || !vehicle)
    return (
      <main className="container workspace">
        <div role="alert" className="notice error">
          {error}
        </div>
        <SmoothLink to="/cars">Browse vehicles</SmoothLink>
      </main>
    );
  const rent = vehicle.listingType === 'Rent',
    own = user?.id === vehicle.seller?._id;
  const images = vehicle.images?.length ? vehicle.images : ['/vehicle-placeholder.svg'];
  const days = Math.ceil((new Date(dates.endDate) - new Date(dates.startDate)) / 86400000);
  async function book(e) {
    e.preventDefault();
    setBusy(true);
    setNotice('');
    setBookingError('');
    try {
      await api.post('/bookings', {
        vehicleId: id,
        startDate: new Date(dates.startDate).toISOString(),
        endDate: new Date(dates.endDate).toISOString(),
      });
      setNotice('Rental request submitted. The owner will review your request.');
    } catch (e) {
      setBookingError(e.response?.data?.message || 'Unable to submit rental request.');
    } finally {
      setBusy(false);
    }
  }
  const origin = location.state?.browseFrom;
  const back =
    origin && /^\/(cars|rentals)(\?|$)/.test(origin.url) ? origin.url : rent ? '/rentals' : '/cars';
  const saved = origin ? getBrowsePosition(origin.key) : null;
  return (
    <main className="container workspace">
      <SmoothLink
        className="back-link"
        to={back}
        replace={!!origin}
        state={saved ? { restoreScroll: { url: back, top: saved.top } } : undefined}
      >
        ← Back to {rent ? 'rentals' : 'cars'}
      </SmoothLink>
      <div className="detail-heading">
        <div>
          <span className="eyebrow red">
            {vehicle.year} · {vehicle.brand}
          </span>
          <h1>{vehicle.title}</h1>
          <p>
            {vehicle.location} · {vehicle.status}
          </p>
        </div>
        <FavoriteButton className="btn btn-secondary" vehicleId={id} />
      </div>
      <div className="detail-layout">
        <div>
          <button
            type="button"
            className="detail-photo-button"
            aria-label="Open vehicle photo viewer"
            onClick={() => setLightbox(true)}
          >
            <img
              className="detail-photo"
              src={imageUrl(images[photo])}
              alt={vehicle.title}
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = '/vehicle-placeholder.svg';
              }}
            />
            <span>
              <Expand size={16} />
              View photos · {images.length}
            </span>
          </button>
          {images.length > 1 && (
            <div className="photo-strip">
              {images.map((src, i) => (
                <button
                  aria-label={'View photo ' + (i + 1)}
                  aria-pressed={i === photo}
                  key={i}
                  onClick={() => setPhoto(i)}
                >
                  <img src={imageUrl(src)} alt={'Vehicle photo ' + (i + 1)} />
                </button>
              ))}
            </div>
          )}
          <section className="panel">
            <h2>Built for your next journey.</h2>
            <dl className="spec-grid">
              {[
                ['Model', vehicle.model],
                ['Year', vehicle.year],
                ['Mileage', vehicle.mileage.toLocaleString() + ' km'],
                ['Transmission', vehicle.transmission],
                ['Fuel', vehicle.fuelType],
                ['Condition', vehicle.condition],
                ['Body type', vehicle.bodyType || 'Not specified'],
                ['Location', vehicle.location],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <h2>About this vehicle</h2>
            <p className="description">{vehicle.description}</p>
          </section>
        </div>
        <aside>
          <ListingManagement
            vehicle={vehicle}
            onChange={(updated) =>
              setVehicle((current) => ({ ...current, ...updated, seller: current.seller }))
            }
          />
          <section className="panel price-panel">
            <span className="eyebrow">{rent ? 'DAILY RATE' : 'ASKING PRICE'}</span>
            <h2>
              EGP {vehicle.price.toLocaleString()}
              {rent && <small> / day</small>}
            </h2>
            <hr />
            <h3>{own ? 'Your listing' : vehicle.seller?.name || 'Owner unavailable'}</h3>
            {!vehicle.isDemo && vehicle.seller?.email && (
              <a className="contact-link" href={'mailto:' + vehicle.seller.email}>
                {vehicle.seller.email}
              </a>
            )}
            {!vehicle.isDemo && vehicle.seller?.phone && (
              <a className="contact-link" href={'tel:' + vehicle.seller.phone}>
                {vehicle.seller.phone}
              </a>
            )}
            {!own && user?.role !== 'admin' && <ListingContact vehicle={vehicle} />}
            {own && (
              <SmoothLink to="/my-listings" className="btn btn-secondary">
                Manage listing
              </SmoothLink>
            )}
            {rent &&
              !own &&
              user?.role !== 'admin' &&
              (vehicle.status !== 'Available' ? (
                <p>This vehicle is currently unavailable.</p>
              ) : (
                <form className="form-stack" onSubmit={book}>
                  <h3>Choose your rental dates</h3>
                  <RentalDatePicker
                    vehicleId={id}
                    value={dates}
                    onChange={(next) => {
                      setDates(next);
                      setBookingError('');
                    }}
                    disabled={busy || !!notice}
                  />
                  {days > 0 && Number.isFinite(days) && (
                    <div className="estimate">
                      {days} days · Estimated total{' '}
                      <strong>EGP {(days * vehicle.price).toLocaleString()}</strong>
                    </div>
                  )}
                  <p className="muted">
                    Charged per started 24-hour day. This request requires owner approval. No online
                    payment is collected.
                  </p>
                  {user ? (
                    <button
                      className="btn btn-primary"
                      disabled={busy || !days || days < 1 || !!notice}
                    >
                      {busy ? 'Submitting…' : 'Request rental'}
                    </button>
                  ) : (
                    <SmoothLink
                      to="/login"
                      state={{ from: location.pathname, rentalDates: dates }}
                      className="btn btn-primary"
                    >
                      Sign in to request rental
                    </SmoothLink>
                  )}
                </form>
              ))}
            {bookingError && (
              <p className="notice error" role="alert">
                {bookingError}
              </p>
            )}
            {notice && (
              <div className="notice success" role="status">
                {notice} <SmoothLink to="/bookings">View bookings →</SmoothLink>
              </div>
            )}
          </section>
        </aside>
      </div>
      <ImageLightbox
        images={images}
        index={photo}
        onChange={setPhoto}
        title={vehicle.title}
        open={lightbox}
        onClose={() => setLightbox(false)}
      />
    </main>
  );
}
