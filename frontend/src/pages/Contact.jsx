import { useEffect, useState } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import SmoothLink from '../components/SmoothLink';
import { LifeBuoy } from 'lucide-react';
export default function Contact() {
  const { user } = useAuth(),
    [form, setForm] = useState({
      name: user?.name || '',
      email: user?.email || '',
      topic: 'Other',
      message: '',
    }),
    [error, setError] = useState(''),
    [reference, setReference] = useState(''),
    [busy, setBusy] = useState(false),
    [tickets, setTickets] = useState([]);
  const change = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  async function load() {
    if (user)
      try {
        setTickets((await api.get('/support/mine')).data);
      } catch {
        /* Optional background work is retried by the next refresh. */
      }
  }
  useEffect(() => {
    setForm((f) => ({ ...f, name: user?.name || '', email: user?.email || '' }));
    load();
  }, [user?.id]);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/support', form);
      setReference(data.id);
      setForm((f) => ({ ...f, message: '' }));
      await load();
    } catch (e) {
      setError(e.response?.data?.message || 'Couldn’t send your message.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="container workspace contact-page">
      <header className="section-heading">
        <div>
          <span className="eyebrow red">WE’RE HERE TO HELP</span>
          <h1>Contact support</h1>
          <p>Tell us what you need help with.</p>
        </div>
        <SmoothLink className="btn btn-secondary" to="/help">
          Browse help
        </SmoothLink>
      </header>
      <div className="account-layout">
        <section className="panel">
          <h2>
            <LifeBuoy size={20} />
            Send a message
          </h2>
          {!user && (
            <p>
              <SmoothLink to="/login">Sign in</SmoothLink> before sending if you want to track
              replies here.
            </p>
          )}
          {reference && (
            <div className="notice success" role="status">
              Message received. Your reference is {reference}.
            </div>
          )}
          {error && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}
          <form className="form-stack" onSubmit={submit}>
            <label>
              Name
              <input
                name="name"
                required
                maxLength={100}
                value={form.name}
                onChange={change}
                autoComplete="name"
              />
            </label>
            <label>
              Email
              <input
                type="email"
                name="email"
                required
                maxLength={254}
                value={form.email}
                onChange={change}
                autoComplete="email"
              />
            </label>
            <label>
              Topic
              <select name="topic" value={form.topic} onChange={change}>
                {['Account', 'Buying', 'Selling', 'Rentals', 'Other'].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Message
              <textarea
                name="message"
                rows={6}
                required
                maxLength={4000}
                value={form.message}
                onChange={change}
              />
            </label>
            <button className="btn btn-primary" disabled={busy}>
              {busy ? 'Sending…' : 'Send message'}
            </button>
          </form>
        </section>
        <section className="panel">
          <div className="section-heading">
            <h2>Your support requests</h2>
            {user && (
              <button className="text-button" onClick={load}>
                Refresh
              </button>
            )}
          </div>
          {!user ? (
            <p>Signed-in requests and support replies appear here.</p>
          ) : !tickets.length ? (
            <p>No support requests yet.</p>
          ) : (
            tickets.map((t) => (
              <article className="support-request" key={t._id}>
                <span className="badge">
                  {t.topic} · {t.status}
                </span>
                <p>{t.message}</p>
                {t.adminNote && (
                  <div className="support-reply">
                    <strong>Support reply</strong>
                    <p>{t.adminNote}</p>
                  </div>
                )}
                <small>
                  {new Date(t.createdAt).toLocaleString()} · {t._id}
                </small>
              </article>
            ))
          )}
        </section>
      </div>
    </main>
  );
}
