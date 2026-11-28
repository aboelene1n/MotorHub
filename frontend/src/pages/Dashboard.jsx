import { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  ArrowRight,
  Plus,
  LayoutDashboard,
  CarFront,
  Heart,
  CalendarDays,
  Inbox,
  Settings,
  RefreshCw,
  Clock3,
  ChevronRight,
  MapPin,
  CheckCircle2,
} from 'lucide-react';
import SmoothLink from '../components/SmoothLink';
import { imageUrl } from '../services/images';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
const money = (n) => 'EGP ' + Number(n || 0).toLocaleString('en-US');
const date = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const statusClass = (status) => String(status || '').toLowerCase();
function Thumb({ vehicle }) {
  return (
    <img
      src={imageUrl(vehicle?.images?.[0])}
      alt={vehicle?.title || 'Vehicle'}
      loading="lazy"
      onError={(e) => {
        e.currentTarget.onerror = null;
        e.currentTarget.src = '/vehicle-placeholder.svg';
      }}
    />
  );
}
export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null),
    [refreshing, setRefreshing] = useState(false),
    [error, setError] = useState(''),
    [filter, setFilter] = useState('All');
  const load = useCallback(async (signal) => {
    setRefreshing(true);
    setError('');
    try {
      const r = await api.get('/dashboard', { signal });
      setData(r.data);
    } catch (e) {
      if (e.code !== 'ERR_CANCELED')
        setError('We couldn’t load your latest activity. Please try again.');
    } finally {
      if (!signal?.aborted) setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    const c = new AbortController();
    load(c.signal);
    return () => c.abort();
  }, [load]);
  const stats = data?.statistics || {},
    firstName = user?.name?.trim().split(/\s+/)[0] || 'Driver',
    listings = data?.recentListings || [],
    bookings = data?.recentBookings || [],
    next = data?.nextRental;
  const shown = listings.filter((v) => filter === 'All' || v.listingType === filter);
  const navigation = [
    { to: '/enquiries', label: 'Buyer enquiries', Icon: Inbox },
    { to: '/notifications', label: 'Notifications', Icon: Inbox },
    { to: '/help', label: 'Help & guidance', Icon: Inbox },
    { to: '/dashboard', label: 'Overview', Icon: LayoutDashboard },
    { to: '/my-listings', label: 'My listings', Icon: CarFront },
    { to: '/bookings', label: 'Rental bookings', Icon: CalendarDays },
    { to: '/favorites', label: 'Saved vehicles', Icon: Heart },
    { to: '/account', label: 'Account settings', Icon: Settings },
  ];
  const cards = [
    {
      label: 'My listings',
      value: stats.totalListings,
      note: `${stats.availableListings || 0} currently available`,
      Icon: CarFront,
      to: '/my-listings',
    },
    {
      label: 'Saved vehicles',
      value: stats.totalFavorites,
      note: 'Your personal shortlist',
      Icon: Heart,
      to: '/favorites',
    },
    {
      label: 'My rentals',
      value: stats.bookingsMade,
      note: 'Bookings you’ve requested',
      Icon: CalendarDays,
      to: '/bookings',
    },
    {
      label: 'Rental requests',
      value: stats.bookingsReceived,
      note: stats.pendingRequests
        ? `${stats.pendingRequests} waiting for your review`
        : 'Requests for your vehicles',
      Icon: Inbox,
      to: '/bookings?view=received',
    },
  ];
  return (
    <main className="container workspace dashboard-page">
      <div className="dash-layout">
        <aside className="dash-sidebar" aria-label="Dashboard navigation">
          <div className="dash-sidebar-title">
            <span className="dash-monogram">{firstName.slice(0, 1).toUpperCase()}</span>
            <div>
              <strong>{user?.name}</strong>
              <small>YOUR MOTORHUB</small>
            </div>
          </div>
          <nav aria-label="Your account">
            {navigation.map(({ to, label, Icon }) => (
              <SmoothLink
                key={to}
                to={to}
                className={to === '/dashboard' ? 'is-current' : ''}
                aria-current={to === '/dashboard' ? 'page' : undefined}
              >
                <Icon size={17} />
                {label}
                {to === '/dashboard' && <span className="dash-nav-dot" />}
              </SmoothLink>
            ))}
          </nav>
          <div className="dash-sidebar-footer">
            <span className="eyebrow red">FIND YOUR NEXT DRIVE</span>
            <p>Your next chapter starts with the right car.</p>
            <SmoothLink to="/cars">
              Explore the collection <ArrowUpRight size={15} />
            </SmoothLink>
          </div>
        </aside>
        <div className="dash-main">
          <header className="dash-page-heading">
            <div>
              <span className="eyebrow red">YOUR DRIVER’S SEAT</span>
              <h1>Dashboard</h1>
              <p>
                {new Date().toLocaleDateString(undefined, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </p>
            </div>
            <div className="dash-heading-actions">
              <button
                className={'dash-refresh ' + (refreshing ? 'is-refreshing' : '')}
                aria-label="Refresh dashboard"
                onClick={() => load()}
                disabled={refreshing}
              >
                <RefreshCw size={17} />
              </button>
              <SmoothLink to="/sell" className="btn btn-primary">
                <Plus size={17} />
                List a vehicle
              </SmoothLink>
            </div>
          </header>
          {error && (
            <div className="dash-error" role="alert">
              <p>{error}</p>
              <button type="button" className="text-button" onClick={() => load()}>
                Try again
              </button>
            </div>
          )}
          {!data && !error ? (
            <div className="dash-loading" role="status" aria-label="Loading dashboard">
              <div className="dash-loading-banner" />
              <div className="dash-stats">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} />
                ))}
              </div>
              <div className="dash-loading-content" />
            </div>
          ) : (
            data && (
              <>
                <section className="dash-welcome">
                  <div>
                    <span className="dash-welcome-label">
                      <span />
                      ALL YOUR DRIVES. ONE PLACE.
                    </span>
                    <h2>
                      Welcome back, <span>{firstName}.</span>
                    </h2>
                    <p>
                      Your garage, your bookings, your next move.
                      <br />
                      Everything you need to keep moving.
                    </p>
                    <SmoothLink to={stats.totalListings ? '/my-listings' : '/cars'}>
                      {stats.totalListings ? 'Manage your garage' : 'Find your next car'}
                      <ArrowRight size={16} />
                    </SmoothLink>
                  </div>
                  <div className="dash-welcome-art" aria-hidden="true">
                    <span className="dash-logo-emblem" />
                  </div>
                </section>
                <section className="dash-stats" aria-label="Account overview">
                  {cards.map(({ label, value, note, Icon, to }) => (
                    <SmoothLink className="dash-stat" to={to} key={label}>
                      <div className="dash-stat-top">
                        <Icon size={19} />
                        <ArrowUpRight size={15} />
                      </div>
                      <strong>{value ?? 0}</strong>
                      <span>{label}</span>
                      <small>{note}</small>
                    </SmoothLink>
                  ))}
                </section>
                {stats.pendingRequests > 0 && (
                  <section className="dash-attention">
                    <div className="dash-attention-icon">
                      <Inbox size={20} />
                    </div>
                    <div>
                      <h2>
                        {stats.pendingRequests} rental request
                        {stats.pendingRequests === 1 ? '' : 's'} need
                        {stats.pendingRequests === 1 ? 's' : ''} your attention
                      </h2>
                      <p>Review the dates and let your next renter know.</p>
                    </div>
                    <SmoothLink to="/bookings?view=received" className="btn btn-secondary">
                      Review requests
                      <ArrowRight size={15} />
                    </SmoothLink>
                  </section>
                )}
                <div className="dash-content-grid">
                  <section className="dash-section dash-garage">
                    <div className="dash-section-heading">
                      <div>
                        <span className="dash-section-eyebrow">YOUR GARAGE</span>
                        <h2>
                          Recent listings<span>{stats.totalListings}</span>
                        </h2>
                      </div>
                      <SmoothLink to="/my-listings" className="dash-view-all">
                        View all
                        <ArrowUpRight size={14} />
                      </SmoothLink>
                    </div>
                    {listings.length > 0 ? (
                      <>
                        <div className="dash-tabs" role="group" aria-label="Filter recent listings">
                          {[
                            ['All', 'All vehicles'],
                            ['Sale', 'For sale'],
                            ['Rent', 'For rent'],
                          ].map(([value, label]) => (
                            <button
                              type="button"
                              key={value}
                              aria-pressed={filter === value}
                              onClick={() => setFilter(value)}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                        <div className="dash-listings">
                          {shown.length ? (
                            shown.map((v) => (
                              <SmoothLink
                                className="dash-listing"
                                key={v._id}
                                to={'/cars/' + v._id}
                              >
                                <div className="dash-listing-photo">
                                  <Thumb vehicle={v} />
                                </div>
                                <div className="dash-listing-info">
                                  <h3>{v.title}</h3>
                                  <p>
                                    {v.year} <span>·</span>{' '}
                                    {v.listingType === 'Rent' ? 'For rent' : 'For sale'}
                                  </p>
                                  <small>
                                    <MapPin size={11} />
                                    {v.location}
                                  </small>
                                </div>
                                <div className="dash-listing-price">
                                  <strong>{money(v.price)}</strong>
                                  {v.listingType === 'Rent' && <small>per day</small>}
                                  <span className={'dash-status status-' + statusClass(v.status)}>
                                    {v.status}
                                  </span>
                                </div>
                                <ChevronRight className="dash-row-arrow" size={16} />
                              </SmoothLink>
                            ))
                          ) : (
                            <div className="dash-filter-empty">
                              No recent {filter === 'Rent' ? 'rental' : 'sale'} listings.
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="dash-empty">
                        <div className="dash-empty-icon">
                          <CarFront size={29} />
                        </div>
                        <h3>Your garage starts here.</h3>
                        <p>List a car for sale or rent and manage it all from this space.</p>
                        <SmoothLink className="btn btn-secondary" to="/sell">
                          <Plus size={15} />
                          Create your first listing
                        </SmoothLink>
                      </div>
                    )}
                  </section>
                  <div className="dash-right-column">
                    <section className="dash-section dash-next-trip">
                      <div className="dash-section-heading">
                        <div>
                          <span className="dash-section-eyebrow">ON THE HORIZON</span>
                          <h2>Your next rental</h2>
                        </div>
                        <CalendarDays size={20} />
                      </div>
                      {next ? (
                        <>
                          <div className="dash-next-photo">
                            <Thumb vehicle={next.vehicle} />
                            <span className="dash-status status-confirmed">Confirmed</span>
                          </div>
                          <h3>{next.vehicle?.title || 'Rental vehicle'}</h3>
                          <div className="dash-trip-dates">
                            <div>
                              <small>PICKUP</small>
                              <strong>{date(next.startDate)}</strong>
                            </div>
                            <ArrowRight size={17} />
                            <div>
                              <small>RETURN</small>
                              <strong>{date(next.endDate)}</strong>
                            </div>
                            <span>
                              {next.totalDays} day{next.totalDays === 1 ? '' : 's'}
                            </span>
                          </div>
                          <SmoothLink
                            className="btn btn-secondary"
                            to={
                              next.payment?.status !== 'Paid'
                                ? '/checkout/' + next._id
                                : '/bookings'
                            }
                          >
                            {next.payment?.status !== 'Paid' ? 'Open checkout' : 'Manage rental'}
                            <ArrowRight size={15} />
                          </SmoothLink>
                        </>
                      ) : (
                        <div className="dash-next-empty">
                          <CalendarDays size={30} />
                          <h3>Make room for a new journey.</h3>
                          <p>Your next confirmed rental will appear here.</p>
                          <SmoothLink to="/rentals">
                            Find a rental
                            <ArrowRight size={15} />
                          </SmoothLink>
                        </div>
                      )}
                    </section>
                  </div>
                </div>
                <section className="dash-section dash-activity">
                  <div className="dash-section-heading">
                    <div>
                      <span className="dash-section-eyebrow">STAY IN THE LOOP</span>
                      <h2>Recent bookings</h2>
                    </div>
                    <SmoothLink className="dash-view-all" to="/bookings">
                      All bookings
                      <ArrowUpRight size={14} />
                    </SmoothLink>
                  </div>
                  {bookings.length ? (
                    <div className="dash-activity-list">
                      {bookings.slice(0, 4).map((b) => (
                        <SmoothLink
                          className="dash-activity-row"
                          key={b._id}
                          to={
                            String(b.owner) === user?.id ? '/bookings?view=received' : '/bookings'
                          }
                        >
                          <span
                            className={
                              'dash-activity-icon ' +
                              (b.status === 'Confirmed' ? 'is-confirmed' : '')
                            }
                          >
                            {b.status === 'Confirmed' ? (
                              <CheckCircle2 size={18} />
                            ) : (
                              <Clock3 size={18} />
                            )}
                          </span>
                          <div>
                            <h3>{b.vehicle?.title || 'Removed vehicle'}</h3>
                            <p>
                              {String(b.owner) === user?.id ? 'Request received' : 'Your rental'}{' '}
                              <span>·</span> {date(b.startDate)} – {date(b.endDate)}
                            </p>
                          </div>
                          <span className={'dash-status status-' + statusClass(b.status)}>
                            {b.status}
                          </span>
                          <strong>{money(b.totalPrice)}</strong>
                          <ChevronRight size={16} />
                        </SmoothLink>
                      ))}
                    </div>
                  ) : (
                    <div className="dash-activity-empty">
                      <Clock3 size={19} />
                      <p>No bookings yet. Your rental activity will appear here.</p>
                      <SmoothLink to="/rentals">
                        Explore rentals
                        <ArrowRight size={14} />
                      </SmoothLink>
                    </div>
                  )}
                </section>
              </>
            )
          )}
        </div>
      </div>
    </main>
  );
}
