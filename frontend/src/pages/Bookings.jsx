import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, Clock3 } from 'lucide-react';
import api from '../services/api';
import SmoothLink from '../components/SmoothLink';
import RentalDatePicker from '../components/RentalDatePicker';
import { useToast } from '../context/ToastContext';
const local = (d) => {
  const value = new Date(d);
  return new Date(+value - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export default function Bookings() {
  const [query, setQuery] = useSearchParams(),
    tab = query.get('view') === 'received' ? 'received' : 'made',
    notify = useToast();
  const [made, setMade] = useState([]),
    [received, setReceived] = useState([]),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(''),
    [error, setError] = useState(''),
    [edit, setEdit] = useState(null),
    [dates, setDates] = useState({ startDate: '', endDate: '' }),
    [confirmCancel, setConfirmCancel] = useState('');
  async function load() {
    try {
      const [a, b] = await Promise.all([
        api.get('/bookings/my-bookings'),
        api.get('/bookings/received'),
      ]);
      setMade(a.data);
      setReceived(b.data);
      setError('');
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to load bookings.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
    const update = () => {
      if (!document.hidden) load();
    };
    const t = setInterval(update, 30000);
    return () => clearInterval(t);
  }, []);
  async function action(id, type, body) {
    setBusy(id);
    setError('');
    try {
      await api[type === 'reschedule' ? 'post' : 'patch'](
        '/bookings/' + id + '/' + (type === 'review' ? 'reschedule' : type),
        body,
      );
      setEdit(null);
      setConfirmCancel('');
      await load();
      notify(type === 'reschedule' ? 'Date change sent to the owner.' : 'Booking updated.');
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to update booking.');
    } finally {
      setBusy('');
    }
  }
  const rows = tab === 'made' ? made : received;
  return (
    <main className="container workspace">
      <header className="section-heading">
        <div>
          <span className="eyebrow red">YOUR JOURNEYS</span>
          <h1>Rental bookings</h1>
          <p>Requests expire after 24 hours or at pickup, whichever comes first.</p>
        </div>
        <SmoothLink to="/rentals" className="btn btn-primary">
          Find a rental
        </SmoothLink>
      </header>
      <div className="tabs" role="tablist" aria-label="Booking view">
        {[
          ['made', `My rentals (${made.length})`],
          ['received', `Requests received (${received.length})`],
        ].map(([value, label]) => (
          <button
            key={value}
            role="tab"
            aria-selected={tab === value}
            onClick={() => setQuery(value === 'received' ? { view: 'received' } : {})}
          >
            {label}
          </button>
        ))}
      </div>
      {error && (
        <div className="notice error" role="alert">
          {error}
          <button onClick={load}>Retry</button>
        </div>
      )}
      {loading ? (
        <p role="status">Loading bookings…</p>
      ) : !rows.length ? (
        <div className="empty-state">
          <CalendarDays size={30} />
          <h2>No bookings here yet.</h2>
          <p>
            {tab === 'made'
              ? 'Choose a rental and request your dates.'
              : 'Requests for your vehicles will appear here.'}
          </p>
        </div>
      ) : (
        <div className="booking-list">
          {rows.map((b) => {
            const upcoming = new Date(b.startDate) > new Date(),
              pendingChange = b.changeRequest?.status === 'Pending';
            return (
              <article className="panel booking-card" key={b._id}>
                <div className="booking-row">
                  <div>
                    <span className={'badge status-' + b.status.toLowerCase()}>{b.status}</span>
                    <h2>
                      {b.vehicle ? (
                        <SmoothLink to={'/cars/' + b.vehicle._id}>{b.vehicle.title}</SmoothLink>
                      ) : (
                        'Removed vehicle'
                      )}
                    </h2>
                    <p>
                      {new Date(b.startDate).toLocaleString()} →{' '}
                      {new Date(b.endDate).toLocaleString()}
                    </p>
                    <p>
                      {b.totalDays} day{b.totalDays === 1 ? '' : 's'} · EGP{' '}
                      {b.totalPrice.toLocaleString()}
                    </p>
                    <p>
                      {tab === 'made'
                        ? 'Owner: ' + (b.owner?.name || 'Unavailable')
                        : 'Renter: ' + (b.renter?.name || 'Unavailable')}
                    </p>
                    {b.status === 'Pending' && (
                      <p className="expiry-note">
                        <Clock3 size={13} />
                        Expires{' '}
                        {new Date(
                          b.expiresAt ||
                            Math.min(+new Date(b.createdAt) + 86400000, +new Date(b.startDate)),
                        ).toLocaleString()}
                      </p>
                    )}
                    <small>Reference: {b._id}</small>
                  </div>
                  <div className="row-actions">
                    {b.payment?.status === 'Paid' && (
                      <>
                        <span className="badge status-confirmed">Paid</span>
                        {tab === 'made' && (
                          <SmoothLink className="btn btn-secondary" to={'/checkout/' + b._id}>
                            View receipt
                          </SmoothLink>
                        )}
                      </>
                    )}
                    {b.payment?.status === 'Refunded' && (
                      <>
                        <span className="badge">Payment reversed</span>
                        {tab === 'made' && (
                          <SmoothLink className="btn btn-secondary" to={'/checkout/' + b._id}>
                            View receipt
                          </SmoothLink>
                        )}
                      </>
                    )}
                    {tab === 'made' &&
                      b.status === 'Confirmed' &&
                      b.payment?.status !== 'Paid' &&
                      upcoming && (
                        <SmoothLink className="btn btn-primary" to={'/checkout/' + b._id}>
                          Checkout
                        </SmoothLink>
                      )}
                    {b.status === 'Pending' && tab === 'received' && (
                      <>
                        <button
                          className="btn btn-primary"
                          disabled={busy === b._id}
                          onClick={() => action(b._id, 'status', { status: 'Confirmed' })}
                        >
                          Approve
                        </button>
                        <button
                          className="btn btn-secondary"
                          disabled={busy === b._id}
                          onClick={() => action(b._id, 'status', { status: 'Rejected' })}
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {upcoming &&
                      ((b.status === 'Pending' && tab === 'made') || b.status === 'Confirmed') &&
                      (confirmCancel === b._id ? (
                        <>
                          <span>Cancel this rental?</span>
                          <button
                            className="btn btn-secondary"
                            disabled={busy === b._id}
                            onClick={() => action(b._id, 'cancel', {})}
                          >
                            Confirm cancellation
                          </button>
                          <button className="text-button" onClick={() => setConfirmCancel('')}>
                            Keep booking
                          </button>
                        </>
                      ) : (
                        <button
                          className="btn btn-secondary"
                          onClick={() => setConfirmCancel(b._id)}
                        >
                          Cancel {b.status === 'Pending' ? 'request' : 'rental'}
                        </button>
                      ))}
                    {tab === 'made' && b.status === 'Confirmed' && upcoming && !pendingChange && (
                      <button
                        className="btn btn-secondary"
                        onClick={() => {
                          setEdit(edit === b._id ? null : b._id);
                          setDates({ startDate: local(b.startDate), endDate: local(b.endDate) });
                        }}
                      >
                        Change dates
                      </button>
                    )}
                  </div>
                </div>
                {pendingChange && (
                  <div className="change-request">
                    <h3>Proposed date change</h3>
                    <p>
                      {new Date(b.changeRequest.startDate).toLocaleString()} →{' '}
                      {new Date(b.changeRequest.endDate).toLocaleString()}
                    </p>
                    <p>
                      New total: EGP {b.changeRequest.totalPrice.toLocaleString()}. Original dates
                      remain reserved until approved.
                    </p>
                    {tab === 'received' ? (
                      <div className="row-actions">
                        <button
                          className="btn btn-primary"
                          disabled={busy === b._id}
                          onClick={() => action(b._id, 'review', { decision: 'Approve' })}
                        >
                          Approve new dates
                        </button>
                        <button
                          className="btn btn-secondary"
                          disabled={busy === b._id}
                          onClick={() => action(b._id, 'review', { decision: 'Reject' })}
                        >
                          Reject new dates
                        </button>
                      </div>
                    ) : (
                      <p>Waiting for the owner’s decision.</p>
                    )}
                  </div>
                )}
                {edit === b._id && (
                  <form
                    className="change-request form-stack"
                    onSubmit={(e) => {
                      e.preventDefault();
                      action(b._id, 'reschedule', {
                        startDate: new Date(dates.startDate).toISOString(),
                        endDate: new Date(dates.endDate).toISOString(),
                      });
                    }}
                  >
                    <h3>Request different dates</h3>
                    <p>
                      The owner must approve. A changed total reverses the previous payment and
                      requires a new checkout.
                    </p>
                    <RentalDatePicker
                      value={dates}
                      onChange={setDates}
                      vehicleId={b.vehicle?._id}
                      excludeBookingId={b._id}
                    />
                    <div className="row-actions">
                      <button
                        className="btn btn-primary"
                        disabled={busy === b._id || !dates.startDate || !dates.endDate}
                      >
                        Send date change
                      </button>
                      <button type="button" className="text-button" onClick={() => setEdit(null)}>
                        Keep current dates
                      </button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
