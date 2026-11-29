import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  RefreshCw,
  ArrowUpRight,
  ChevronRight,
  X,
  Eye,
  ShieldCheck,
  Mail,
  Inbox,
  SlidersHorizontal,
} from 'lucide-react';
import api from '../services/api';
import Pagination from '../components/Pagination';
import SmoothLink from '../components/SmoothLink';
import { imageUrl } from '../services/images';
import AdminOverview from './AdminOverview';
const sections = {
  summary: [
    'Platform overview',
    'A clear view of the people, vehicles and activity across MotorHub.',
  ],
  vehicles: [
    'Listing management',
    'Review every vehicle and control what appears in the marketplace.',
  ],
  users: ['User management', 'Manage access to MotorHub and review registered accounts.'],
  bookings: ['Rental activity', 'Follow bookings across the platform, from request to completion.'],
  reports: ['Reports & moderation', 'Review reported listings and record your decision.'],
  support: ['Support desk', 'Respond to questions and resolve requests from MotorHub users.'],
  mailbox: ['Recovery inbox', 'Private password-reset messages for account recovery.'],
};
const statuses = {
  vehicles: ['Published', 'Hidden'],
  users: ['Active', 'Suspended', 'Removed'],
  bookings: ['Pending', 'Confirmed', 'Completed', 'Cancelled', 'Rejected', 'Expired'],
  reports: ['Open', 'Resolved', 'Dismissed'],
  support: ['Open', 'Resolved'],
};
const date = (d) =>
  new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const money = (n) => 'EGP ' + Number(n || 0).toLocaleString('en-US');
function Badge({ children, warn = false }) {
  return <span className={'console-status ' + (warn ? 'is-warning' : '')}>{children}</span>;
}
export default function Admin() {
  const [params, setParams] = useSearchParams(),
    section = Object.hasOwn(sections, params.get('tab')) ? params.get('tab') : 'summary',
    page = Math.max(1, Number(params.get('page')) || 1),
    q = params.get('q') || '',
    status = params.get('status') || '';
  const [record, setRecord] = useState(null),
    [error, setError] = useState(''),
    [actionError, setActionError] = useState(''),
    [refreshing, setRefreshing] = useState(false),
    [action, setAction] = useState(null),
    [note, setNote] = useState(''),
    [busy, setBusy] = useState(false),
    [search, setSearch] = useState(q),
    [preview, setPreview] = useState(null),
    [profile, setProfile] = useState({ name: '', email: '', phone: '' });
  const dialog = useRef(),
    previewDialog = useRef(),
    serial = useRef(0),
    key = [section, page, q, status].join('|'),
    data = record?.key === key ? record.payload : null;
  async function load() {
    const request = ++serial.current;
    setRefreshing(true);
    try {
      const r = await api.get('/admin/' + section, {
        params: { page, q: q || undefined, status: status || undefined },
      });
      if (request === serial.current) {
        setRecord({ key, payload: r.data });
        setError('');
      }
    } catch (e) {
      if (request === serial.current)
        setError(e.response?.data?.message || 'Couldn’t load this workspace. Please try again.');
    } finally {
      if (request === serial.current) setRefreshing(false);
    }
  }
  useEffect(() => {
    setError('');
    load();
    return () => {
      serial.current++;
    };
  }, [key]);
  useEffect(() => setSearch(q), [q]);
  useEffect(() => {
    setAction(null);
    setPreview(null);
  }, [section]);
  useEffect(() => {
    if (action) dialog.current?.showModal();
    else dialog.current?.close();
  }, [action]);
  useEffect(() => {
    if (preview) previewDialog.current?.showModal();
    else previewDialog.current?.close();
  }, [preview]);
  function filter(values) {
    const next = new URLSearchParams(params);
    next.delete('page');
    for (const [k, v] of Object.entries(values)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next);
  }
  function ask(item, kind, label) {
    setNote('');
    setActionError('');
    setProfile({ name: item.name || '', email: item.email || '', phone: item.phone || '' });
    setAction({ item, kind, label, section });
  }
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      let body;
      let suffix = '';
      if (action.section === 'users') {
        if (action.kind === 'edit') {
          body = profile;
          suffix = '/profile';
        } else if (action.kind === 'archive' || action.kind === 'restore') {
          body = { archived: action.kind === 'archive' };
          suffix = '/archive';
        } else body = { isSuspended: !action.item.isSuspended };
      } else if (action.section === 'vehicles')
        body = { moderationStatus: action.kind, reason: note };
      else body = { status: action.kind, note };
      await api.patch('/admin/' + action.section + '/' + action.item._id + suffix, body);
      setAction(null);
      await load();
    } catch (e) {
      setActionError(
        e.response?.data?.message || 'Unable to save this decision. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }
  const headings = {
    vehicles: ['Vehicle', 'Owner', 'Offer', 'Visibility', 'Actions'],
    users: ['Account', 'Role', 'Joined', 'Access', 'Actions'],
    bookings: ['Vehicle & reference', 'Participants', 'Rental dates', 'Status', 'Payment'],
    reports: ['Report', 'Listing', 'Reported by', 'Status', 'Actions'],
    support: ['Request', 'From', 'Received', 'Status', 'Actions'],
  }[section];
  return (
    <main className="console-page">
      <header className="console-page-header">
        <div>
          <span className="console-overline">
            MOTORHUB / {section === 'summary' ? 'OVERVIEW' : 'OPERATIONS'}
          </span>
          <h1>{sections[section][0]}</h1>
          <p>{sections[section][1]}</p>
        </div>
        <button
          className={'console-refresh ' + (refreshing ? 'is-refreshing' : '')}
          onClick={load}
          disabled={refreshing}
        >
          <RefreshCw size={15} />
          <span>Refresh</span>
        </button>
      </header>
      {error && (
        <div className="console-error" role="alert">
          <p>{error}</p>
          <button onClick={load}>Try again</button>
        </div>
      )}
      {!data && !error ? (
        <div className="console-loading" role="status">
          <span />
          Loading {section === 'summary' ? 'platform overview' : sections[section][0].toLowerCase()}
          …
        </div>
      ) : section === 'summary' && data ? (
        <AdminOverview data={data} />
      ) : (
        <>
          {section !== 'mailbox' && (
            <div className="console-record-toolbar">
              <form
                role="search"
                onSubmit={(e) => {
                  e.preventDefault();
                  filter({ q: search.trim() });
                }}
              >
                <Search size={17} />
                <input
                  aria-label="Search administration records"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    section === 'vehicles'
                      ? 'Search title, brand or model…'
                      : section === 'users'
                        ? 'Search name or email…'
                        : section === 'bookings'
                          ? 'Search vehicle or participant…'
                          : section === 'reports'
                            ? 'Search report reason…'
                            : 'Search name, email or message…'
                  }
                  maxLength={200}
                />
                <button type="submit">Search</button>
              </form>
              <label>
                <SlidersHorizontal size={15} />
                <span className="sr-only">Filter status</span>
                <select
                  aria-label="Filter status"
                  value={status}
                  onChange={(e) => filter({ status: e.target.value })}
                >
                  <option value="">All {section === 'vehicles' ? 'visibility' : 'statuses'}</option>
                  {statuses[section]?.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {section === 'mailbox' && (
            <div className="console-mail-note">
              <ShieldCheck size={19} />
              <p>
                This inbox is accessible only to administrators. Reset messages are stored locally;
                no external email service is used.
              </p>
            </div>
          )}
          {data &&
            (section === 'mailbox' ? (
              <div className="console-mail-list">
                {data.items.length ? (
                  data.items.map((item) => (
                    <article className="console-panel console-mail" key={item.id}>
                      <div>
                        <span className="console-mail-icon">
                          <Mail size={20} />
                        </span>
                        <div>
                          <Badge>LOCAL DELIVERY</Badge>
                          <h2>{item.subject}</h2>
                          <p>To: {item.to}</p>
                        </div>
                        <small>{date(item.createdAt)}</small>
                      </div>
                      <p className="preserve-text">{item.text}</p>
                      <SmoothLink
                        className="btn btn-secondary"
                        to={new URL(item.resetUrl).pathname + new URL(item.resetUrl).search}
                      >
                        Open password reset
                        <ArrowUpRight size={15} />
                      </SmoothLink>
                    </article>
                  ))
                ) : (
                  <Empty section={section} />
                )}
              </div>
            ) : (
              <section className="console-panel console-table-panel">
                <div className="console-table-heading">
                  <div>
                    <h2>
                      {section === 'vehicles'
                        ? 'All listings'
                        : section === 'users'
                          ? 'Registered accounts'
                          : section === 'bookings'
                            ? 'All bookings'
                            : section === 'reports'
                              ? 'Listing reports'
                              : 'Support requests'}
                    </h2>
                    <span>{data.count}</span>
                  </div>
                  <small>{q || status ? 'Filtered results' : 'Across the platform'}</small>
                </div>
                {data.items.length ? (
                  <div className="console-table-scroll">
                    <table className="console-table">
                      <thead>
                        <tr>
                          {headings.map((h) => (
                            <th key={h} scope="col">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {data.items.map((item) => (
                          <tr key={item._id}>
                            {section === 'vehicles' && (
                              <>
                                <td>
                                  <button
                                    className="console-vehicle-name"
                                    onClick={() => setPreview(item)}
                                  >
                                    <img
                                      src={imageUrl(item.images?.[0])}
                                      alt=""
                                      onError={(e) => {
                                        e.currentTarget.onerror = null;
                                        e.currentTarget.src = '/vehicle-placeholder.svg';
                                      }}
                                    />
                                    <span>
                                      <strong>{item.title}</strong>
                                      <small>
                                        {item.year} · {item.brand} · {item.status}
                                      </small>
                                    </span>
                                  </button>
                                </td>
                                <td>
                                  <strong>{item.seller?.name || 'Removed account'}</strong>
                                  <small>{item.seller?.email}</small>
                                </td>
                                <td>
                                  <strong>{money(item.price)}</strong>
                                  <small>
                                    {item.listingType === 'Rent' ? 'Per day · Rental' : 'For sale'}
                                  </small>
                                </td>
                                <td>
                                  <Badge warn={item.moderationStatus === 'Hidden'}>
                                    {item.moderationStatus || 'Published'}
                                  </Badge>
                                </td>
                                <td>
                                  <div className="console-table-actions">
                                    <SmoothLink
                                      className="console-row-button"
                                      to={'/cars/' + item._id}
                                    >
                                      Open listing
                                    </SmoothLink>
                                    <SmoothLink
                                      className="console-row-button"
                                      to={'/sell?edit=' + item._id}
                                    >
                                      Edit
                                    </SmoothLink>
                                    <button
                                      className="console-icon-action"
                                      aria-label={'Review ' + item.title}
                                      title="Review listing"
                                      onClick={() => setPreview(item)}
                                    >
                                      <Eye size={17} />
                                    </button>
                                    <button
                                      className="console-row-button"
                                      onClick={() =>
                                        ask(
                                          item,
                                          item.moderationStatus === 'Hidden'
                                            ? 'Published'
                                            : 'Hidden',
                                          item.moderationStatus === 'Hidden'
                                            ? 'Publish listing'
                                            : 'Hide listing',
                                        )
                                      }
                                    >
                                      {item.moderationStatus === 'Hidden' ? 'Publish' : 'Hide'}
                                    </button>
                                  </div>
                                </td>
                              </>
                            )}
                            {section === 'users' && (
                              <>
                                <td>
                                  <div className="console-person">
                                    <span>{item.name.slice(0, 1).toUpperCase()}</span>
                                    <div>
                                      <strong>{item.name}</strong>
                                      <small>{item.email}</small>
                                    </div>
                                  </div>
                                </td>
                                <td>
                                  <Badge>
                                    {item.role === 'admin' ? 'Administrator' : 'Member'}
                                  </Badge>
                                </td>
                                <td>{date(item.createdAt)}</td>
                                <td>
                                  <Badge warn={item.isSuspended}>
                                    {item.archivedAt
                                      ? 'Removed'
                                      : item.isSuspended
                                        ? 'Suspended'
                                        : 'Active'}
                                  </Badge>
                                </td>
                                <td>
                                  {item.role !== 'admin' && (
                                    <div className="console-table-actions">
                                      {!item.archivedAt && (
                                        <button
                                          className="console-row-button"
                                          onClick={() => ask(item, 'edit', 'Edit member details')}
                                        >
                                          Edit user
                                        </button>
                                      )}
                                      <button
                                        className="console-row-button"
                                        onClick={() =>
                                          ask(
                                            item,
                                            item.archivedAt ? 'restore' : 'archive',
                                            item.archivedAt
                                              ? 'Restore removed account'
                                              : 'Remove account',
                                          )
                                        }
                                      >
                                        {item.archivedAt
                                          ? 'Restore removed account'
                                          : 'Remove account'}
                                      </button>
                                    </div>
                                  )}
                                  {item.role !== 'admin' && !item.archivedAt ? (
                                    <button
                                      className="console-row-button"
                                      onClick={() =>
                                        ask(
                                          item,
                                          '',
                                          item.isSuspended ? 'Restore account' : 'Suspend account',
                                        )
                                      }
                                    >
                                      {item.isSuspended ? 'Restore account' : 'Suspend account'}
                                    </button>
                                  ) : (
                                    <span className="console-protected">
                                      <ShieldCheck size={13} />
                                      {item.archivedAt ? 'Removed' : 'Protected'}
                                    </span>
                                  )}
                                </td>
                              </>
                            )}
                            {section === 'bookings' && (
                              <>
                                <td>
                                  <strong>{item.vehicle?.title || 'Removed listing'}</strong>
                                  <small className="console-reference">{item._id}</small>
                                </td>
                                <td>
                                  <strong>{item.renter?.name || 'Removed renter'}</strong>
                                  <small>Owner: {item.owner?.name || 'Removed owner'}</small>
                                </td>
                                <td>
                                  <strong>
                                    {date(item.startDate)} → {date(item.endDate)}
                                  </strong>
                                  <small>
                                    {item.totalDays} days · {money(item.totalPrice)}
                                  </small>
                                </td>
                                <td>
                                  <Badge
                                    warn={['Pending', 'Expired', 'Cancelled', 'Rejected'].includes(
                                      item.status,
                                    )}
                                  >
                                    {item.status}
                                  </Badge>
                                  {item.changeRequest?.status === 'Pending' && (
                                    <small>Date change awaiting owner</small>
                                  )}
                                </td>
                                <td>
                                  <Badge>{item.payment?.status || 'Unpaid'}</Badge>
                                  <small>Sandbox payment</small>
                                </td>
                              </>
                            )}
                            {section === 'reports' && (
                              <>
                                <td>
                                  <strong className="console-truncate" title={item.reason}>
                                    {item.reason}
                                  </strong>
                                  <small>{date(item.createdAt)}</small>
                                </td>
                                <td>
                                  <strong>{item.vehicle?.title || 'Removed listing'}</strong>
                                  <small>{item.vehicle?.moderationStatus || '—'}</small>
                                </td>
                                <td>{item.reporter?.name || 'Removed account'}</td>
                                <td>
                                  <Badge warn={item.status === 'Open'}>{item.status}</Badge>
                                </td>
                                <td>
                                  <div className="console-table-actions">
                                    <button
                                      className="console-row-button"
                                      onClick={() => setPreview({ ...item, recordType: 'report' })}
                                    >
                                      Details
                                    </button>
                                    {item.status === 'Open' && (
                                      <button
                                        className="console-row-button is-primary"
                                        onClick={() => ask(item, 'Resolved', 'Resolve report')}
                                      >
                                        Review
                                        <ChevronRight size={13} />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </>
                            )}
                            {section === 'support' && (
                              <>
                                <td>
                                  <strong>{item.topic}</strong>
                                  <small className="console-truncate" title={item.message}>
                                    {item.message}
                                  </small>
                                </td>
                                <td>
                                  <strong>{item.name}</strong>
                                  <small>{item.email}</small>
                                </td>
                                <td>{date(item.createdAt)}</td>
                                <td>
                                  <Badge warn={item.status === 'Open'}>{item.status}</Badge>
                                </td>
                                <td>
                                  <button
                                    className="console-row-button"
                                    onClick={() => setPreview({ ...item, recordType: 'support' })}
                                  >
                                    Open request
                                    <ArrowUpRight size={13} />
                                  </button>
                                </td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Empty
                    section={section}
                    filtered={!!(q || status)}
                    clear={() => filter({ q: '', status: '' })}
                  />
                )}
                <Pagination
                  page={data.page}
                  totalPages={data.totalPages}
                  onChange={(n) => {
                    const next = new URLSearchParams(params);
                    next.set('page', String(n));
                    setParams(next);
                  }}
                />
              </section>
            ))}
        </>
      )}
      <dialog
        ref={dialog}
        className="feature-dialog console-dialog"
        aria-labelledby="admin-action-title"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) setAction(null);
        }}
      >
        <div className="console-dialog-title">
          <h2 id="admin-action-title">{action?.label}</h2>
          <button disabled={busy} aria-label="Close action" onClick={() => setAction(null)}>
            <X size={19} />
          </button>
        </div>
        <p>
          {action?.item.title ||
            action?.item.name ||
            action?.item.vehicle?.title ||
            'Review this request.'}
        </p>
        {action?.item.reason && <blockquote>{action.item.reason}</blockquote>}
        {action?.item.message && <blockquote>{action.item.message}</blockquote>}
        {action?.section === 'users' && (
          <p>
            {action.kind === 'edit'
              ? 'Edit name, email or phone. Changing the email ends current sessions and invalidates password-reset links.'
              : action.kind === 'archive'
                ? 'Removal disables access and hides published listings. History is retained, and this action can be reversed using the Removed filter. Resolve active rentals first.'
                : action.kind === 'restore'
                  ? 'Restore access and listings hidden by account removal. Listings hidden separately by moderation remain hidden.'
                  : 'Suspension ends current sessions and prevents sign-in. Restoring access requires a fresh sign-in.'}
          </p>
        )}
        <form className="form-stack" onSubmit={save}>
          {actionError && (
            <p className="notice error" role="alert">
              {actionError}
            </p>
          )}
          {action?.section === 'users' && action.kind === 'edit' && (
            <>
              <label>
                Name
                <input
                  required
                  maxLength={100}
                  value={profile.name}
                  onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
                />
              </label>
              <label>
                Email
                <input
                  type="email"
                  required
                  maxLength={254}
                  value={profile.email}
                  onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))}
                />
              </label>
              <label>
                Phone (optional)
                <input
                  type="tel"
                  maxLength={30}
                  value={profile.phone}
                  onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
                />
              </label>
            </>
          )}

          {action &&
            (action.section === 'reports' ||
              action.section === 'support' ||
              (action.section === 'vehicles' && action.kind === 'Hidden')) && (
              <label>
                {action.section === 'support' ? 'Support reply' : 'Review note'}
                <textarea
                  required
                  maxLength={2000}
                  rows={5}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
            )}
          <div className="row-actions">
            <button className="btn btn-primary" disabled={busy}>
              {busy ? 'Saving…' : 'Confirm'}
            </button>
            <button
              className="btn btn-secondary"
              type="button"
              disabled={busy}
              onClick={() => setAction(null)}
            >
              Cancel
            </button>
          </div>
        </form>
      </dialog>
      <dialog
        ref={previewDialog}
        className="feature-dialog console-dialog console-preview"
        aria-labelledby="admin-preview-title"
        onCancel={(e) => {
          e.preventDefault();
          setPreview(null);
        }}
      >
        <div className="console-dialog-title">
          <h2 id="admin-preview-title">
            {preview?.recordType === 'support'
              ? 'Support request'
              : preview?.recordType === 'report'
                ? 'Listing report'
                : 'Listing review'}
          </h2>
          <button aria-label="Close review" onClick={() => setPreview(null)}>
            <X size={19} />
          </button>
        </div>
        {preview &&
          (preview.recordType ? (
            <>
              <Badge warn={preview.status === 'Open'}>{preview.status}</Badge>
              <h3>
                {preview.recordType === 'report'
                  ? preview.vehicle?.title || 'Removed listing'
                  : preview.topic}
              </h3>
              <p>
                {preview.recordType === 'report'
                  ? 'Reported by ' + (preview.reporter?.name || 'Removed account')
                  : preview.name + ' · ' + preview.email}
              </p>
              <blockquote>{preview.reason || preview.message}</blockquote>
              {preview.adminNote && (
                <div className="support-reply">
                  <strong>Administrator note</strong>
                  <p>{preview.adminNote}</p>
                </div>
              )}
              {preview.recordType === 'support' && !preview.user && (
                <p className="console-guest-note">
                  Guest request: deliver your reply separately to the email above.
                </p>
              )}
              {preview.status === 'Open' && (
                <div className="row-actions">
                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      setPreview(null);
                      ask(
                        preview,
                        'Resolved',
                        preview.recordType === 'support' ? 'Reply and resolve' : 'Resolve report',
                      );
                    }}
                  >
                    {preview.recordType === 'support' ? 'Reply and resolve' : 'Resolve report'}
                  </button>
                  {preview.recordType === 'report' && (
                    <button
                      className="btn btn-secondary"
                      onClick={() => {
                        setPreview(null);
                        ask(preview, 'Dismissed', 'Dismiss report');
                      }}
                    >
                      Dismiss report
                    </button>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <img
                className="console-preview-image"
                src={imageUrl(preview.images?.[0])}
                alt={preview.title}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = '/vehicle-placeholder.svg';
                }}
              />
              <h3>{preview.title}</h3>
              <p>
                {preview.seller?.name} · {preview.seller?.email}
              </p>
              <dl className="console-preview-specs">
                {[
                  ['Offer', preview.listingType],
                  ['Price', money(preview.price)],
                  ['Year', preview.year],
                  ['Mileage', Number(preview.mileage).toLocaleString() + ' km'],
                  ['Transmission', preview.transmission],
                  ['Fuel', preview.fuelType],
                  ['Location', preview.location],
                  ['Visibility', preview.moderationStatus || 'Published'],
                ].map(([key, value]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="preserve-text">{preview.description}</p>
              {preview.moderationReason && (
                <blockquote>Moderation note: {preview.moderationReason}</blockquote>
              )}
              <button
                className="btn btn-primary"
                onClick={() => {
                  setPreview(null);
                  ask(
                    preview,
                    preview.moderationStatus === 'Hidden' ? 'Published' : 'Hidden',
                    preview.moderationStatus === 'Hidden' ? 'Publish listing' : 'Hide listing',
                  );
                }}
              >
                {preview.moderationStatus === 'Hidden' ? 'Publish listing' : 'Hide listing'}
              </button>
            </>
          ))}
      </dialog>
    </main>
  );
}
function Empty({ section, filtered, clear }) {
  return (
    <div className="console-empty">
      <Inbox size={28} />
      <h3>
        {filtered
          ? 'No matching records'
          : section === 'mailbox'
            ? 'No recovery messages yet'
            : 'Nothing to review here'}
      </h3>
      <p>
        {filtered
          ? 'Try another search or clear the status filter.'
          : section === 'mailbox'
            ? 'Local password-reset messages will appear in this private inbox.'
            : 'New activity will appear as people use MotorHub.'}
      </p>
      {filtered && (
        <button className="console-row-button" onClick={clear}>
          Clear filters
        </button>
      )}
    </div>
  );
}
