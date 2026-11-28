import {
  ArrowUpRight,
  CarFront,
  Users,
  CalendarDays,
  Flag,
  ArrowRight,
  CheckCircle2,
  Inbox,
} from 'lucide-react';
import SmoothLink from '../components/SmoothLink';
import { imageUrl } from '../services/images';
export default function AdminOverview({ data }) {
  const pending = data.openReports + data.openTickets,
    peak = Math.max(1, ...data.timeline.flatMap((d) => [d.users, d.listings, d.bookings]));
  const cards = [
    [
      'Total listings',
      data.listings,
      `${data.published} published · ${data.hidden} hidden`,
      CarFront,
      'vehicles',
    ],
    ['Registered users', data.users, `${data.suspended} suspended`, Users, 'users'],
    [
      'Rental bookings',
      data.bookings,
      `${data.pendingBookings} awaiting approval`,
      CalendarDays,
      'bookings',
    ],
    ['Open reports', data.openReports, 'Listing reports awaiting review', Flag, 'reports'],
  ];
  return (
    <>
      <div className="console-kpis">
        {cards.map(([title, value, note, Icon, tab]) => (
          <SmoothLink to={'/admin?tab=' + tab} className="console-kpi" key={title}>
            <div>
              <span>{title}</span>
              <Icon size={18} />
            </div>
            <strong>{value}</strong>
            <div>
              <small>{note}</small>
              <ArrowUpRight size={15} />
            </div>
          </SmoothLink>
        ))}
      </div>
      <section className={'console-attention ' + (!pending ? 'is-clear' : '')}>
        <span className="console-attention-icon">
          {pending ? <Inbox size={23} /> : <CheckCircle2 size={23} />}
        </span>
        <div>
          <span className="console-overline">REVIEW QUEUE</span>
          <h2>
            {pending
              ? `${pending} item${pending === 1 ? '' : 's'} need your attention`
              : 'Your review queue is clear'}
          </h2>
          <p>
            {pending
              ? `${data.openReports} open reports and ${data.openTickets} support requests across MotorHub.`
              : 'New reports and support requests will appear here.'}
          </p>
        </div>
        <SmoothLink
          to={'/admin?tab=' + (data.openReports ? 'reports' : 'support')}
          className="btn btn-secondary"
        >
          {pending ? 'Open queue' : 'View support'}
          <ArrowRight size={15} />
        </SmoothLink>
      </section>
      <div className="console-overview-grid">
        <section className="console-panel console-growth">
          <div className="console-panel-title">
            <div>
              <h2>Platform activity</h2>
              <p>New records created in the last 7 days · UTC</p>
            </div>
            <span className="console-period">7 DAYS</span>
          </div>
          <div className="console-chart-legend">
            <span>
              <i className="users" />
              Users
            </span>
            <span>
              <i className="listings" />
              Listings
            </span>
            <span>
              <i className="bookings" />
              Bookings
            </span>
          </div>
          <div
            className="console-chart"
            role="img"
            aria-label={
              'Daily platform activity: ' +
              data.timeline
                .map(
                  (d) =>
                    `${d.date}: ${d.users} users, ${d.listings} listings, ${d.bookings} bookings`,
                )
                .join('; ')
            }
          >
            {data.timeline.map((d) => (
              <div className="console-chart-day" key={d.date}>
                <div>
                  {['users', 'listings', 'bookings'].map((key) => (
                    <span
                      key={key}
                      className={key}
                      title={`${d.date}: ${d[key]} ${key}`}
                      style={{ height: (d[key] / peak) * 100 + '%' }}
                    />
                  ))}
                </div>
                <small>
                  {new Date(d.date + 'T12:00:00Z').toLocaleDateString(undefined, {
                    weekday: 'short',
                    timeZone: 'UTC',
                  })}
                </small>
              </div>
            ))}
          </div>
        </section>
        <section className="console-panel">
          <div className="console-panel-title">
            <div>
              <h2>Inventory at a glance</h2>
              <p>Across every account</p>
            </div>
            <CarFront size={20} />
          </div>
          <div className="console-inventory-total">
            <strong>{data.listings}</strong>
            <span>total vehicles</span>
          </div>
          <div className="console-inventory-track">
            <span
              style={{
                width: (data.listings ? (data.saleListings / data.listings) * 100 : 0) + '%',
              }}
            />
          </div>
          <div className="console-inventory-key">
            <span>
              <i />
              For sale<strong>{data.saleListings}</strong>
            </span>
            <span>
              <i />
              For rent<strong>{data.rentalListings}</strong>
            </span>
          </div>
          <div className="console-inventory-status">
            <span>
              Available<strong>{data.availableListings}</strong>
            </span>
            <span>
              Hidden by moderation<strong>{data.hidden}</strong>
            </span>
            <span>
              Confirmed rentals<strong>{data.confirmedBookings}</strong>
            </span>
          </div>
        </section>
      </div>
      <div className="console-overview-grid">
        <section className="console-panel">
          <div className="console-panel-title">
            <div>
              <h2>Latest listings</h2>
              <p>Recently added to the platform</p>
            </div>
            <SmoothLink to="/admin?tab=vehicles">
              Manage
              <ArrowUpRight size={14} />
            </SmoothLink>
          </div>
          {data.latestListings.length ? (
            <div className="console-recent-list">
              {data.latestListings.map((v) => (
                <SmoothLink to={'/admin?tab=vehicles&q=' + encodeURIComponent(v.title)} key={v._id}>
                  <img
                    src={imageUrl(v.images?.[0])}
                    alt=""
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = '/vehicle-placeholder.svg';
                    }}
                  />
                  <div>
                    <strong>{v.title}</strong>
                    <small>
                      {v.seller?.name || 'Removed account'} ·{' '}
                      {v.listingType === 'Rent' ? 'For rent' : 'For sale'}
                    </small>
                  </div>
                  <span
                    className={
                      'console-status ' + (v.moderationStatus === 'Hidden' ? 'is-warning' : '')
                    }
                  >
                    {v.moderationStatus || 'Published'}
                  </span>
                </SmoothLink>
              ))}
            </div>
          ) : (
            <ConsoleEmpty text="No listings have been created yet." />
          )}
        </section>
        <section className="console-panel">
          <div className="console-panel-title">
            <div>
              <h2>Needs review</h2>
              <p>Oldest open items first</p>
            </div>
            <Flag size={18} />
          </div>
          {data.queue.length ? (
            <div className="console-queue">
              {data.queue.map((q) => (
                <SmoothLink key={q.type + q.id} to={'/admin?tab=' + q.type}>
                  <span className={'console-queue-symbol ' + q.type}>
                    {q.type === 'reports' ? <Flag size={16} /> : <Inbox size={16} />}
                  </span>
                  <div>
                    <strong>{q.title}</strong>
                    <small>
                      {q.type === 'reports' ? 'Listing report' : 'Support request'} ·{' '}
                      {new Date(q.createdAt).toLocaleDateString()}
                    </small>
                  </div>
                  <ArrowUpRight size={15} />
                </SmoothLink>
              ))}
            </div>
          ) : (
            <ConsoleEmpty text="No reports or support requests waiting." />
          )}
          <div className="console-new-members">
            <div>
              <Users size={15} />
              <strong>Recent members</strong>
            </div>
            {data.latestUsers.length ? (
              data.latestUsers.map((u) => (
                <SmoothLink
                  key={u._id}
                  to={'/admin?tab=users&q=' + encodeURIComponent(u.email)}
                  title={u.name}
                >
                  <span>{u.name.slice(0, 1).toUpperCase()}</span>
                  <small>{u.name.split(' ')[0]}</small>
                </SmoothLink>
              ))
            ) : (
              <small>No members yet.</small>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
function ConsoleEmpty({ text }) {
  return (
    <div className="console-inline-empty">
      <CheckCircle2 size={22} />
      <p>{text}</p>
    </div>
  );
}
