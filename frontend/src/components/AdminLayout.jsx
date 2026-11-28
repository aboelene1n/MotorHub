import { useEffect, useState } from 'react';
import { Outlet, useLocation, useSearchParams } from 'react-router-dom';
import {
  LayoutDashboard,
  CarFront,
  Users,
  CalendarDays,
  Flag,
  MessagesSquare,
  Mail,
  Settings,
  ArrowUpRight,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react';
import SmoothLink from './SmoothLink';
import ScrollToTop from './ScrollToTop';
import { useAuth } from '../context/AuthContext';
import useSmoothNavigate from '../hooks/useSmoothNavigate';
const sections = [
  ['summary', 'Overview', LayoutDashboard],
  ['vehicles', 'Listings', CarFront],
  ['users', 'Users', Users],
  ['bookings', 'Rental activity', CalendarDays],
  ['reports', 'Reports', Flag],
  ['support', 'Support', MessagesSquare],
  ['mailbox', 'Recovery inbox', Mail],
];
export default function AdminLayout() {
  const { user, logout } = useAuth(),
    navigate = useSmoothNavigate(),
    location = useLocation(),
    [params] = useSearchParams(),
    [menu, setMenu] = useState(false);
  const section =
      location.pathname === '/admin/account' ? 'account' : params.get('tab') || 'summary',
    label =
      section === 'account'
        ? 'Account & security'
        : sections.find((s) => s[0] === section)?.[1] || 'Overview';
  useEffect(() => {
    setMenu(false);
  }, [location.key]);
  useEffect(() => {
    const close = (e) => {
      if (e.key === 'Escape') setMenu(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);
  return (
    <div className="admin-workspace">
      <a className="skip-link" href="#admin-main">
        Skip to admin content
      </a>
      <ScrollToTop />
      {menu && (
        <button
          className="console-scrim"
          aria-label="Close administration menu"
          onClick={() => setMenu(false)}
        />
      )}
      <aside
        className={'console-sidebar ' + (menu ? 'is-open' : '')}
        aria-label="Administration navigation"
      >
        <SmoothLink to="/admin" className="console-brand">
          <img src="/motorhub-logo.png" alt="MotorHub" />
          <span>ADMINISTRATION</span>
        </SmoothLink>
        <div className="console-workspace-label">
          <span className="console-shield">
            <ShieldCheck size={17} />
          </span>
          <div>
            <strong>Platform workspace</strong>
            <small>Administrator access</small>
          </div>
          <button
            className="console-close"
            aria-label="Close administration menu"
            onClick={() => setMenu(false)}
          >
            <X size={19} />
          </button>
        </div>
        <span className="console-nav-label">WORKSPACE</span>
        <nav>
          {sections.map(([key, title, Icon]) => (
            <SmoothLink
              key={key}
              to={key === 'summary' ? '/admin' : '/admin?tab=' + key}
              className={section === key ? 'is-active' : ''}
              aria-current={section === key ? 'page' : undefined}
            >
              <Icon size={18} />
              <span>{title}</span>
              {section === key && <i />}
            </SmoothLink>
          ))}
        </nav>
        <div className="console-sidebar-bottom">
          <SmoothLink to="/admin/account" className={section === 'account' ? 'is-active' : ''}>
            <Settings size={17} />
            Account & security
          </SmoothLink>
          <SmoothLink to="/cars">
            <ArrowUpRight size={17} />
            Open marketplace
          </SmoothLink>
          <button
            onClick={async () => {
              await logout();
              navigate('/login', { replace: true });
            }}
          >
            <LogOut size={17} />
            Sign out
          </button>
          <div className="console-identity">
            <span>{user.name.slice(0, 1).toUpperCase()}</span>
            <div>
              <strong>{user.name}</strong>
              <small>Administrator</small>
            </div>
          </div>
        </div>
      </aside>
      <div className="console-body">
        <header className="console-topbar">
          <div>
            <button
              className="console-menu"
              aria-label="Open administration menu"
              aria-expanded={menu}
              onClick={() => setMenu((v) => !v)}
            >
              <Menu size={20} />
            </button>
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>{label}</strong>
          </div>
          <div>
            <span className="console-role">
              <ShieldCheck size={13} />
              Admin
            </span>
            <SmoothLink
              to="/admin/account"
              className="console-avatar"
              aria-label="Administrator account"
            >
              {user.name.slice(0, 1).toUpperCase()}
            </SmoothLink>
          </div>
        </header>
        <div id="admin-main" tabIndex={-1} className="console-content">
          <Outlet />
        </div>
        <footer className="console-footer">
          <span>MotorHub · Administration</span>
          <span>Users · Listings · Rentals</span>
        </footer>
      </div>
    </div>
  );
}
