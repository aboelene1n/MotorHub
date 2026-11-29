import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import useSmoothNavigate from '../hooks/useSmoothNavigate';
import SmoothLink from './SmoothLink';
import api from '../services/api';
export default function ListingManagement({ vehicle, onChange }) {
  const { user } = useAuth(),
    notify = useToast(),
    navigate = useSmoothNavigate();
  const dialog = useRef();
  const [action, setAction] = useState(''),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const admin = user?.role === 'admin';
  const owner = user?.id === String(vehicle.seller?._id || vehicle.seller);
  useEffect(() => {
    if (action) dialog.current?.showModal();
    else dialog.current?.close();
  }, [action]);
  if (!admin && !owner) return null;
  const hidden = vehicle.moderationStatus === 'Hidden';
  function open(next) {
    setAction(next);
    setReason('');
    setError('');
  }
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (action === 'Delete') {
        await api.delete('/vehicles/' + vehicle._id);
        notify('Listing deleted.');
        navigate(admin ? '/admin?tab=vehicles' : '/my-listings');
      } else {
        const { data } = await api.patch('/admin/vehicles/' + vehicle._id, {
          moderationStatus: action === 'Hide' ? 'Hidden' : 'Published',
          reason: reason.trim(),
        });
        onChange(data.vehicle);
        notify(action === 'Hide' ? 'Listing hidden from the marketplace.' : 'Listing published.');
      }
      setAction('');
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to update this listing. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="panel listing-management"
      aria-label={admin ? 'Administrator listing controls' : 'Your listing controls'}
    >
      <h2>{admin ? 'Manage this listing' : 'Your listing'}</h2>
      {hidden && <p className="notice">Hidden from the marketplace. {vehicle.moderationReason}</p>}
      <div className="row-actions">
        {admin && (
          <button className="btn btn-secondary" onClick={() => open(hidden ? 'Publish' : 'Hide')}>
            {hidden ? 'Publish listing' : 'Hide listing'}
          </button>
        )}
        <SmoothLink className="btn btn-secondary" to={'/sell?edit=' + vehicle._id}>
          Edit listing
        </SmoothLink>
        <button className="btn btn-secondary" onClick={() => open('Delete')}>
          Delete listing
        </button>
        {admin && (
          <SmoothLink className="text-button" to="/admin?tab=vehicles">
            Administration
          </SmoothLink>
        )}
      </div>
      <dialog
        ref={dialog}
        className="feature-dialog"
        aria-labelledby="listing-action-title"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) setAction('');
        }}
      >
        <h2 id="listing-action-title">{action} listing?</h2>
        <p>{vehicle.title}</p>
        <p>
          {action === 'Delete'
            ? 'This permanently removes the listing. Active rental bookings must be resolved first.'
            : action === 'Hide'
              ? 'This removes the listing from public browsing and notifies the owner. You can publish it again.'
              : 'This makes the listing visible in the marketplace again when its status is Available.'}
        </p>
        <form className="form-stack" onSubmit={submit}>
          {action === 'Hide' && (
            <label>
              Reason for hiding
              <textarea
                required
                minLength={1}
                maxLength={2000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          )}
          {error && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}
          <div className="row-actions">
            <button
              className="btn btn-primary"
              disabled={busy || (action === 'Hide' && !reason.trim())}
            >
              {busy ? 'Saving...' : 'Confirm ' + action.toLowerCase()}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => setAction('')}
            >
              Cancel
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
