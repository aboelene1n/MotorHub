import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { MessageSquare, ArrowRight, Send } from 'lucide-react';
import api from '../services/api';
import SmoothLink from '../components/SmoothLink';
import Pagination from '../components/Pagination';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
export default function Enquiries() {
  const { id } = useParams(),
    [params, setParams] = useSearchParams(),
    { user } = useAuth(),
    notify = useToast();
  const received = params.get('view') === 'received',
    page = Number(params.get('page') || 1);
  const [record, setRecord] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const data = record?.key === [id, received, page].join(':') ? record.payload : null;
  async function load() {
    try {
      const r = await api.get(id ? '/inquiries/' + id : '/inquiries', {
        params: id ? undefined : { view: received ? 'received' : 'sent', page },
      });
      setRecord({ key: [id, received, page].join(':'), payload: r.data });
      setError('');
    } catch (e) {
      setError(e.response?.data?.message || 'Couldn’t load your enquiries.');
    }
  }
  useEffect(() => {
    setRecord(null);
    setMessage('');
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 15000);
    return () => clearInterval(timer);
  }, [id, received, page]);
  async function update(status) {
    setBusy(true);
    try {
      await api.patch('/inquiries/' + id + '/status', { status });
      await load();
      notify('Enquiry updated.');
    } catch (e) {
      setError(e.response?.data?.message || 'Couldn’t update this enquiry.');
    } finally {
      setBusy(false);
    }
  }
  async function reply(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/inquiries/' + id + '/messages', { message });
      setMessage('');
      await load();
    } catch (e) {
      setError(e.response?.data?.message || 'Couldn’t send your reply.');
    } finally {
      setBusy(false);
    }
  }
  const seller = id && String(data?.seller?._id) === user.id,
    closed = data && ['Closed', 'Declined'].includes(data.status);
  return (
    <main className="container workspace inbox-page">
      <header className="section-heading">
        <div>
          <span className="eyebrow red">KEEP THE CONVERSATION MOVING</span>
          <h1>{id ? 'Vehicle enquiry' : 'Buyer enquiries'}</h1>
          <p>
            {id
              ? 'Discuss the car and confirm a test-drive request.'
              : 'Questions and test drives, tracked in one place.'}
          </p>
        </div>
        {id ? (
          <SmoothLink className="btn btn-secondary" to="/enquiries">
            All enquiries
          </SmoothLink>
        ) : (
          <SmoothLink className="btn btn-primary" to="/cars">
            Browse cars
          </SmoothLink>
        )}
      </header>
      {error && (
        <div className="notice error" role="alert">
          {error}
          <button onClick={load}>Retry</button>
        </div>
      )}
      {!id && (
        <div className="tabs">
          <button aria-pressed={!received} onClick={() => setParams({})}>
            My enquiries
          </button>
          <button aria-pressed={received} onClick={() => setParams({ view: 'received' })}>
            Received enquiries
          </button>
        </div>
      )}
      {!data && !error ? (
        <p role="status">Loading enquiries…</p>
      ) : id && data ? (
        <>
          <section className="panel">
            <div className="section-heading">
              <div>
                <span className="badge">
                  {data.type === 'TestDrive' ? 'Test drive' : 'Question'} · {data.status}
                </span>
                <h2>
                  {data.vehicle ? (
                    <SmoothLink to={'/cars/' + data.vehicle._id}>{data.vehicle.title}</SmoothLink>
                  ) : (
                    'Removed vehicle'
                  )}
                </h2>
                <p>
                  Buyer: {data.buyer?.name || 'Unavailable'} · Seller:{' '}
                  {data.seller?.name || 'Unavailable'}
                </p>
                {data.preferredDate && (
                  <p>Requested test drive: {new Date(data.preferredDate).toLocaleString()}</p>
                )}
              </div>
              <div className="row-actions">
                {seller && data.type === 'TestDrive' && data.status === 'Open' && (
                  <>
                    <button
                      className="btn btn-primary"
                      disabled={busy}
                      onClick={() => update('Accepted')}
                    >
                      Accept test drive
                    </button>
                    <button
                      className="btn btn-secondary"
                      disabled={busy}
                      onClick={() => update('Declined')}
                    >
                      Decline
                    </button>
                  </>
                )}
                {!closed && (
                  <button
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={() => update('Closed')}
                  >
                    Close enquiry
                  </button>
                )}
              </div>
            </div>
            <div className="message-thread">
              {data.messages.map((m) => (
                <article
                  key={m._id}
                  className={
                    'message-bubble ' + (String(m.author?._id) === user.id ? 'is-own' : '')
                  }
                >
                  <strong>{m.author?.name || 'Participant'}</strong>
                  <p>{m.text}</p>
                  <small>{new Date(m.sentAt).toLocaleString()}</small>
                </article>
              ))}
            </div>
            {closed ? (
              <p>This conversation is {data.status.toLowerCase()}.</p>
            ) : (
              <form className="form-stack reply-form" onSubmit={reply}>
                <label>
                  Reply
                  <textarea
                    required
                    rows={3}
                    maxLength={2000}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Write a reply…"
                  />
                </label>
                <button className="btn btn-primary" disabled={busy || !message.trim()}>
                  <Send size={16} />
                  {busy ? 'Sending…' : 'Send reply'}
                </button>
              </form>
            )}
          </section>
        </>
      ) : data?.items.length ? (
        <>
          <div className="enquiry-list">
            {data.items.map((q) => (
              <SmoothLink className="panel enquiry-row" key={q._id} to={'/enquiries/' + q._id}>
                <MessageSquare size={22} />
                <div>
                  <span className="badge">
                    {q.type === 'TestDrive' ? 'Test drive' : 'Question'} · {q.status}
                  </span>
                  <h2>{q.vehicle?.title || 'Removed vehicle'}</h2>
                  <p>{q.messages.at(-1)?.text}</p>
                  <small>
                    {received ? q.buyer?.name : q.seller?.name} ·{' '}
                    {new Date(q.updatedAt).toLocaleDateString()}
                  </small>
                </div>
                <ArrowRight size={17} />
              </SmoothLink>
            ))}
          </div>
          <Pagination
            page={data.page}
            totalPages={data.totalPages}
            onChange={(n) =>
              setParams({ ...(received ? { view: 'received' } : {}), page: String(n) })
            }
          />
        </>
      ) : (
        <div className="empty-state">
          <MessageSquare size={30} />
          <h2>No enquiries yet.</h2>
          <p>
            {received
              ? 'Messages about your sale listings will appear here.'
              : 'Ask a seller a question or request a test drive from a vehicle page.'}
          </p>
        </div>
      )}
    </main>
  );
}
