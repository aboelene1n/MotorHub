import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  User,
  Menu,
  X,
  ChevronDown,
  LayoutDashboard,
  Heart,
  CalendarDays,
  CarFront,
  MessageSquare,
  Bell,
  Settings,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationsContext';
import SmoothLink from './SmoothLink';
import useSmoothNavigate from '../hooks/useSmoothNavigate';
export default function Navbar() {
  const { user, logout } = useAuth(),
    { unread } = useNotifications(),
    navigate = useSmoothNavigate(),
    location = useLocation(),
    [menuOpen, setMenuOpen] = useState(false),
    account = useRef();
  useEffect(() => {
    setMenuOpen(false);
    if (account.current) account.current.open = false;
  }, [location.key]);
  useEffect(() => {
    const close = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        if (account.current?.open) {
          account.current.open = false;
          account.current.querySelector('summary')?.focus();
        }
      }
    };
    const outside = (e) => {
      if (account.current && !account.current.contains(e.target)) account.current.open = false;
    };
    window.addEventListener('keydown', close);
    window.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('keydown', close);
      window.removeEventListener('pointerdown', outside);
    };
  }, []);
  const active = (path) =>
    (path === '/' ? location.pathname === '/' : location.pathname.startsWith(path)) ? 'active' : '';
  const links =
    user?.role === 'admin'
      ? [
          ['/admin', 'Admin workspace', LayoutDashboard],
          ['/admin/account', 'Account & security', Settings],
        ]
      : [
          ['/dashboard', 'Dashboard', LayoutDashboard],
          ['/my-listings', 'My listings', CarFront],
          ['/bookings', 'Rental bookings', CalendarDays],
          ['/enquiries', 'Buyer enquiries', MessageSquare],
          ['/favorites', 'Saved vehicles', Heart],
          ['/notifications', 'Notifications', Bell],
          ['/account', 'Account settings', Settings],
        ];
  return (
    <header className="navbar">
      <div className="navbar-container">
        <SmoothLink to="/" className="navbar-brand">
          <img src="/motorhub-logo.png" alt="MotorHub - Drive Better" />
        </SmoothLink>
        <nav
          id="main-navigation"
          aria-label="Main navigation"
          className={'nav-links ' + (menuOpen ? 'is-open' : '')}
        >
          <SmoothLink to="/" className={active('/')}>
            Home
          </SmoothLink>
          <SmoothLink to="/cars" className={active('/cars')}>
            Buy a Car
          </SmoothLink>
          <SmoothLink to="/rentals" className={active('/rentals')}>
            Rent a Car
          </SmoothLink>
          {user?.role !== 'admin' && (
            <SmoothLink to="/sell" className={active('/sell')}>
              List a Vehicle
            </SmoothLink>
          )}
        </nav>
        <div className="nav-actions">
          {user ? (
            <details ref={account} className="account-menu">
              <summary className="nav-user" aria-label={user.name + ' account menu'}>
                <User size={17} />
                <span>{user.name}</span>
                {unread > 0 && user.role !== 'admin' && (
                  <i className="account-unread" aria-label={unread + ' unread notifications'} />
                )}
                <ChevronDown size={13} />
              </summary>
              <div className="account-menu-panel">
                <div className="account-menu-heading">
                  <strong>{user.name}</strong>
                  <small>{user.role === 'admin' ? 'Administrator' : user.email}</small>
                </div>
                {links.map(([to, label, Icon]) => (
                  <SmoothLink to={to} key={to}>
                    <Icon size={16} />
                    {label}
                    {to === '/notifications' && unread > 0 && (
                      <span className="account-menu-count">{unread}</span>
                    )}
                  </SmoothLink>
                ))}
                <button
                  onClick={async () => {
                    await logout();
                    navigate('/login', { replace: true });
                  }}
                >
                  <LogOut size={16} />
                  Sign out
                </button>
              </div>
            </details>
          ) : (
            <>
              <SmoothLink to="/login" className="login-btn">
                Login
              </SmoothLink>
              <SmoothLink to="/register" className="signup-btn">
                Get Started
              </SmoothLink>
            </>
          )}
          <button
            type="button"
            className="menu-toggle"
            aria-controls="main-navigation"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </div>
    </header>
  );
}
