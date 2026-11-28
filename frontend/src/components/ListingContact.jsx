import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Flag, CarFront, X } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import useSmoothNavigate from '../hooks/useSmoothNavigate';
import { useLocation } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
export default function ListingContact({ vehicle }) {
  const { user } = useAuth(),
    navigate = useSmoothNavigate(),
    location = useLocation(),
    notify = useToast(),
    dialog = useRef();
  const [type, setType] = useState(''),
    [message, setMessage] = useState(''),
    [day, setDay] = useState(''),
    [time, setTime] = useState('10:00'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    if (type) dialog.current?.showModal();
    else dialog.current?.close();
  }, [type]);
  function open(next) {
    if (!user) {
      navigate('/login', { state: { from: location.pathname } });
      return;
    }
    setType(next);
    setError('');
    setMessage('');
    setDay('');
  }
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (type === 'Report') {
        await api.post('/reports', { vehicleId: vehicle._id, reason: message });
        setType('');
        notify('Listing report submitted for review.');
      } else {
        const { data } = await api.post('/inquiries', {
          vehicleId: vehicle._id,
          type,
          message,
          preferredDate:
            type === 'TestDrive' ? new Date(day + 'T' + time).toISOString() : undefined,
        });
        setType('');
        navigate('/enquiries/' + data.inquiry._id);
        notify('Your enquiry has been sent.');
      }
    } catch (e) {
      setError(e.response?.data?.message || 'Couldn’t send your message. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="listing-contact-actions">
        {vehicle.listingType === 'Sale' && vehicle.status === 'Available' && (
          <>
            <button className="btn btn-primary" type="button" onClick={() => open('Question')}>
              <MessageSquare size={16} />
              Ask the seller
            </button>
            <button className="btn btn-secondary" type="button" onClick={() => open('TestDrive')}>
              <CarFront size={16} />
              Request a test drive
            </button>
          </>
        )}
        <button className="text-button report-listing" type="button" onClick={() => open('Report')}>
          <Flag size={13} />
          Report listing
        </button>
      </div>
      <dialog
        ref={dialog}
        className="feature-dialog"
        aria-labelledby="listing-contact-title"
        onCancel={(e) => {
          e.preventDefault();
          setType('');
        }}
      >
        <div className="feature-dialog-heading">
          <h2 id="listing-contact-title">
            {type === 'Report'
              ? 'Report this listing'
              : type === 'TestDrive'
                ? 'Request a test drive'
                : 'Ask the seller'}
          </h2>
          <button
            type="button"
            className="calendar-icon-button"
            aria-label="Close enquiry"
            onClick={() => setType('')}
          >
            <X size={19} />
          </button>
        </div>
        <p>{vehicle.title}</p>
        <form className="form-stack" onSubmit={submit}>
          {type === 'TestDrive' && (
            <div className="form-grid">
              <label>
                Preferred date
                <input
                  type="date"
                  required
                  value={day}
                  min={new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
                    .toISOString()
                    .slice(0, 10)}
                  onChange={(e) => setDay(e.target.value)}
                  onClick={(e) => {
                    try {
                      e.currentTarget.showPicker?.();
                    } catch {
                      /* Optional background work is retried by the next refresh. */
                    }
                  }}
                />
              </label>
              <label>
                Preferred time
                <select value={time} onChange={(e) => setTime(e.target.value)}>
                  {Array.from(
                    { length: 48 },
                    (_, i) =>
                      `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`,
                  ).map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <label>
            {type === 'Report' ? 'Reason for report' : 'Your message'}
            <textarea
              rows={5}
              required
              maxLength={2000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={
                type === 'Report'
                  ? 'Tell us what needs reviewing…'
                  : 'Ask about the car or introduce yourself…'
              }
            />
          </label>
          {error && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Sending…' : type === 'Report' ? 'Submit report' : 'Send enquiry'}
          </button>
        </form>
      </dialog>
    </>
  );
}
