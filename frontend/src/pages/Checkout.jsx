import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ShieldCheck, CheckCircle2, ArrowLeft } from 'lucide-react';
import api from '../services/api';
import SmoothLink from '../components/SmoothLink';
import { useToast } from '../context/ToastContext';
const money = (n) => 'EGP ' + Number(n).toLocaleString('en-US');
export default function Checkout() {
  const { id } = useParams(),
    notify = useToast();
  const [booking, setBooking] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [confirmed, setConfirmed] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setBooking(null);
    setError('');
    setLoading(true);
    setConfirmed(false);
    api
      .get('/bookings/' + id + '/checkout')
      .then((r) => {
        if (active) setBooking(r.data.booking);
      })
      .catch((e) => {
        if (active) setError(e.response?.data?.message || 'Couldn’t load this checkout.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, retry]);
  async function pay(e) {
    e.preventDefault();
    if (!confirmed) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/bookings/' + id + '/demo-payment', { confirmDemo: true });
      setBooking((b) => ({ ...b, payment: data.payment }));
      notify('Payment recorded. No money was charged.');
    } catch (e) {
      setError(e.response?.data?.message || 'Payment could not be recorded. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  const refunded = booking?.payment?.status === 'Refunded',
    paid = booking?.payment?.status === 'Paid';
  return (
    <main className="container workspace checkout-page">
      <SmoothLink className="back-link" to="/bookings">
        <ArrowLeft size={16} />
        Back to bookings
      </SmoothLink>
      <header className="filter-heading">
        <span className="eyebrow red">MOTORHUB PAYMENTS</span>
        <h1>{paid || refunded ? 'Payment receipt' : 'Checkout'}</h1>
        <p>This is a simulation. No card details or real money are involved.</p>
      </header>
      <div className="demo-banner">
        <ShieldCheck size={21} />
        <div>
          <strong>Sandbox checkout · No real charge</strong>
          <p>Payments are simulated. You will not be asked for card details.</p>
        </div>
      </div>
      {loading ? (
        <p role="status">Loading checkout…</p>
      ) : !booking ? (
        <div className="panel">
          <p className="notice error" role="alert">
            {error}
          </p>
          <button className="btn btn-secondary" onClick={() => setRetry((v) => v + 1)}>
            Retry
          </button>
        </div>
      ) : (
        <div className="checkout-layout">
          <section className="panel">
            <h2>Your rental</h2>
            <h3>{booking.vehicle?.title || 'Removed vehicle'}</h3>
            <dl className="checkout-summary">
              <div>
                <dt>Owner</dt>
                <dd>{booking.owner?.name || 'Unavailable'}</dd>
              </div>
              <div>
                <dt>Pickup</dt>
                <dd>{new Date(booking.startDate).toLocaleString()}</dd>
              </div>
              <div>
                <dt>Return</dt>
                <dd>{new Date(booking.endDate).toLocaleString()}</dd>
              </div>
              <div>
                <dt>Rental period</dt>
                <dd>
                  {booking.totalDays} day{booking.totalDays === 1 ? '' : 's'}
                </dd>
              </div>
              <div>
                <dt>Booking status</dt>
                <dd>{booking.status}</dd>
              </div>
              <div className="checkout-total">
                <dt>Total</dt>
                <dd>{money(booking.totalPrice)}</dd>
              </div>
            </dl>
            <p className="muted">Booking reference: {booking._id}</p>
          </section>
          <section className="panel">
            {paid || refunded ? (
              <>
                <CheckCircle2 className="receipt-icon" size={36} />
                <h2>{refunded ? 'Payment reversed' : 'Payment recorded'}</h2>
                <p>
                  {refunded
                    ? 'This simulated payment was reversed after cancellation. No real money was involved.'
                    : 'This receipt records a sandbox payment. No funds were transferred.'}
                </p>
                <dl className="checkout-summary">
                  <div>
                    <dt>Amount</dt>
                    <dd>{money(booking.payment.amount)}</dd>
                  </div>
                  <div>
                    <dt>Recorded</dt>
                    <dd>{new Date(booking.payment.paidAt).toLocaleString()}</dd>
                  </div>
                  <div>
                    <dt>Reference</dt>
                    <dd className="receipt-reference">{booking.payment.reference}</dd>
                  </div>
                </dl>
                <SmoothLink className="btn btn-primary" to="/bookings">
                  View my bookings
                </SmoothLink>
              </>
            ) : booking.status !== 'Confirmed' ? (
              <>
                <h2>
                  {booking.status === 'Pending'
                    ? 'Awaiting owner approval'
                    : 'Checkout unavailable'}
                </h2>
                <p>
                  {booking.status === 'Pending'
                    ? 'Checkout becomes available once the owner confirms your rental request.'
                    : 'This booking is ' +
                      booking.status.toLowerCase() +
                      '. No new payment can be recorded.'}
                </p>
                <SmoothLink className="btn btn-secondary" to="/bookings">
                  View booking status
                </SmoothLink>
              </>
            ) : (
              <form className="form-stack" onSubmit={pay}>
                <h2>Confirm your booking payment</h2>
                {booking.paymentHistory?.length > 0 && (
                  <p className="notice">
                    The previous payment was reversed after a price-changing date update. This
                    checkout uses the new total.
                  </p>
                )}
                <p>The amount comes from your booking. You won’t be asked for payment details.</p>
                <label className="demo-consent">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    required
                  />
                  I understand no money will be charged.
                </label>
                {error && (
                  <p role="alert" className="notice error">
                    {error}
                  </p>
                )}
                <button className="btn btn-primary" disabled={!confirmed || busy}>
                  {busy ? 'Recording payment…' : 'Confirm payment · ' + money(booking.totalPrice)}
                </button>
              </form>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
