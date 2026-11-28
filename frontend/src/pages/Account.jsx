import { useEffect, useState } from 'react';
import { UserRound, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import SmoothLink from '../components/SmoothLink';
export default function Account() {
  const { user, updateProfile, changePassword } = useAuth(),
    notify = useToast();
  const [details, setDetails] = useState({ name: user.name, phone: user.phone || '' }),
    [passwords, setPasswords] = useState({
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    }),
    [saving, setSaving] = useState(false),
    [changing, setChanging] = useState(false),
    [error, setError] = useState(''),
    [passwordError, setPasswordError] = useState(''),
    [show, setShow] = useState(false),
    [saved, setSaved] = useState('');
  useEffect(
    () => setDetails({ name: user.name, phone: user.phone || '' }),
    [user.name, user.phone],
  );
  const dirty = details.name !== user.name || details.phone !== (user.phone || '');
  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSaved('');
    try {
      await updateProfile(details);
      setSaved('Your details are up to date.');
      notify('Account details saved.');
    } catch (e) {
      setError(e.response?.data?.message || 'Couldn’t save your details. Please try again.');
    } finally {
      setSaving(false);
    }
  }
  async function password(e) {
    e.preventDefault();
    setPasswordError('');
    if (passwords.newPassword.length < 8) {
      setPasswordError('Password must be at least 8 characters.');
      return;
    }
    if (new TextEncoder().encode(passwords.newPassword).length > 72) {
      setPasswordError('Password is too long. Please choose a shorter password.');
      return;
    }
    if (passwords.newPassword !== passwords.confirmPassword) {
      setPasswordError('Your new passwords don’t match.');
      return;
    }
    setChanging(true);
    try {
      await changePassword({
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      notify('Password changed. Your other sessions have been signed out.');
    } catch (e) {
      setPasswordError(
        e.response?.data?.message || 'Couldn’t change your password. Please try again.',
      );
    } finally {
      setChanging(false);
    }
  }
  return (
    <main className="container workspace account-page">
      <header className="section-heading">
        <div>
          <span className="eyebrow red">
            {user.role === 'admin' ? 'ADMINISTRATOR' : 'YOUR MOTORHUB'}
          </span>
          <h1>Account settings</h1>
          <p>Your details, your security, all in one place.</p>
        </div>
        <SmoothLink
          className="btn btn-secondary"
          to={user.role === 'admin' ? '/admin' : '/dashboard'}
        >
          Back to dashboard
        </SmoothLink>
      </header>
      <div className="account-layout">
        <section className="panel">
          <div className="account-section-title">
            <UserRound size={21} />
            <h2>Personal details</h2>
          </div>
          <form className="form-stack" onSubmit={save}>
            <label>
              Full name
              <input
                name="name"
                value={details.name}
                onChange={(e) => {
                  setDetails({ ...details, name: e.target.value });
                  setSaved('');
                }}
                required
                maxLength={100}
                autoComplete="name"
              />
            </label>
            <label>
              Email
              <input
                value={user.email}
                readOnly
                aria-describedby="email-note"
                type="email"
                autoComplete="email"
              />
            </label>
            <p id="email-note" className="muted">
              This is the email you use to sign in.
            </p>
            <label>
              Phone number (optional)
              <input
                type="tel"
                name="phone"
                value={details.phone}
                onChange={(e) => {
                  setDetails({ ...details, phone: e.target.value });
                  setSaved('');
                }}
                maxLength={30}
                placeholder="Your contact number"
                autoComplete="tel"
              />
            </label>
            {error && (
              <p role="alert" className="notice error">
                {error}
              </p>
            )}
            {saved && (
              <p role="status" className="notice success">
                {saved}
              </p>
            )}
            <button className="btn btn-primary" disabled={!dirty || saving}>
              {saving ? 'Saving…' : 'Save details'}
            </button>
          </form>
        </section>
        <section className="panel">
          <div className="account-section-title">
            <ShieldCheck size={21} />
            <h2>Password & security</h2>
          </div>
          <p>Changing your password signs out your other sessions.</p>
          <form className="form-stack" onSubmit={password}>
            {[
              ['currentPassword', 'Current password'],
              ['newPassword', 'New password'],
              ['confirmPassword', 'Confirm new password'],
            ].map(([name, label]) => (
              <label key={name}>
                {label}
                <input
                  type={show ? 'text' : 'password'}
                  name={name}
                  value={passwords[name]}
                  onChange={(e) => setPasswords({ ...passwords, [name]: e.target.value })}
                  required
                  autoComplete={name === 'currentPassword' ? 'current-password' : 'new-password'}
                  minLength={name === 'currentPassword' ? undefined : 8}
                />
              </label>
            ))}
            <div className="password-tools">
              <small>Use at least 8 characters.</small>
              <button
                className="text-button"
                type="button"
                aria-pressed={show}
                onClick={() => setShow((v) => !v)}
              >
                {show ? <EyeOff size={15} /> : <Eye size={15} />}{' '}
                {show ? 'Hide passwords' : 'Show passwords'}
              </button>
            </div>
            {passwordError && (
              <p role="alert" className="notice error">
                {passwordError}
              </p>
            )}
            <button className="btn btn-primary" disabled={changing}>
              {changing ? 'Updating…' : 'Change password'}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
