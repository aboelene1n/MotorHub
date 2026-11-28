import { useEffect, useState } from 'react';
import { Bell, CheckCheck, ArrowUpRight } from 'lucide-react';
import api from '../services/api';
import SmoothLink from '../components/SmoothLink';
import Pagination from '../components/Pagination';
import { useNotifications } from '../context/NotificationsContext';
export default function Notifications() {
  const { refresh } = useNotifications(),
    [data, setData] = useState(null),
    [page, setPage] = useState(1),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function load() {
    try {
      const r = await api.get('/notifications', { params: { page } });
      setData(r.data);
      setError('');
      refresh();
    } catch (e) {
      setError(e.response?.data?.message || 'Couldn’t load notifications.');
    }
  }
  useEffect(() => {
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 20000);
    return () => clearInterval(timer);
  }, [page]);
  async function read(id) {
    try {
      await api.patch('/notifications/' + id + '/read');
      setData((d) => ({
        ...d,
        items: d.items.map((n) => (n._id === id ? { ...n, readAt: new Date().toISOString() } : n)),
      }));
      refresh();
    } catch {
      setError('Couldn’t mark the notification as read.');
    }
  }
  async function all() {
    setBusy(true);
    try {
      await api.patch('/notifications/read-all');
      await load();
    } catch {
      setError('Couldn’t update notifications.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="container workspace inbox-page">
      <header className="section-heading">
        <div>
          <span className="eyebrow red">STAY IN THE LOOP</span>
          <h1>Notifications</h1>
          <p>Rental updates, replies and account activity.</p>
        </div>
        <button className="btn btn-secondary" disabled={busy || !data?.unread} onClick={all}>
          <CheckCheck size={17} />
          Mark all as read
        </button>
      </header>
      {error && (
        <div className="notice error" role="alert">
          {error}
          <button onClick={load}>Retry</button>
        </div>
      )}
      {!data && !error ? (
        <p role="status">Loading notifications…</p>
      ) : data?.items.length ? (
        <>
          <div className="notification-list">
            {data.items.map((n) => (
              <article
                key={n._id}
                className={'notification-item ' + (!n.readAt ? 'is-unread' : '')}
              >
                <Bell size={20} />
                <div>
                  <h2>
                    <SmoothLink to={n.href} onClick={() => read(n._id)}>
                      {n.title}
                      <ArrowUpRight size={15} />
                    </SmoothLink>
                  </h2>
                  <p>{n.message}</p>
                  <small>{new Date(n.createdAt).toLocaleString()}</small>
                </div>
                {!n.readAt && (
                  <button className="text-button" onClick={() => read(n._id)}>
                    Mark read
                  </button>
                )}
              </article>
            ))}
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />
        </>
      ) : (
        <div className="empty-state">
          <Bell size={30} />
          <h2>You’re all caught up.</h2>
          <p>New activity will appear here.</p>
        </div>
      )}
    </main>
  );
}
