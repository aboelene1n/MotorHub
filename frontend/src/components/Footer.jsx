import SmoothLink from './SmoothLink';
export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-content">
        <SmoothLink to="/" className="navbar-brand footer-brand">
          <img src="/motorhub-logo.png" alt="MotorHub - Drive Better" />
        </SmoothLink>
        <p>Find it. Drive it. Love it.</p>
        <nav className="footer-help" aria-label="Help and information">
          <SmoothLink to="/help">Help & booking rules</SmoothLink>
          <SmoothLink to="/contact">Contact</SmoothLink>
          <SmoothLink to="/about">About MotorHub</SmoothLink>
        </nav>
        <small>© {new Date().getFullYear()} MotorHub. All rights reserved.</small>
      </div>
    </footer>
  );
}
