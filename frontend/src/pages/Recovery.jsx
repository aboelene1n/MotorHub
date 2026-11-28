import PasswordInput from '../components/PasswordInput';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../services/api';
import SmoothLink from '../components/SmoothLink';
export default function Recovery({ reset = false }) {
  const [params] = useSearchParams(),
    [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [confirm, setConfirm] = useState(''),
    [mode, setMode] = useState('email'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [done, setDone] = useState(false);
  useEffect(() => {
    api
      .get('/auth/recovery-options')
      .then((r) => setMode(r.data.deliveryMode))
      .catch(() => {});
  }, []);
  async function submit(e) {
    e.preventDefault();
    setError('');
    if (reset && password !== confirm) {
      setError('Your passwords don’t match.');
      return;
    }
    if (reset && (password.length < 8 || new TextEncoder().encode(password).length > 72)) {
      setError('Use at least 8 characters and choose a shorter password if it is very long.');
      return;
    }
    setBusy(true);
    try {
      await api.post(
        reset ? '/auth/reset-password' : '/auth/forgot-password',
        reset ? { token: params.get('token'), newPassword: password } : { email },
      );
      setDone(true);
    } catch (e) {
      setError(e.response?.data?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-page">
      <section className="auth-card">
        <span className="auth-eyebrow">GET BACK ON THE ROAD</span>
        <h1>{reset ? 'Set a new password' : 'Forgot your password?'}</h1>
        {done ? (
          <>
            <p role="status">
              {reset
                ? 'Your password has been reset. Sign in with your new password.'
                : mode === 'demo'
                  ? 'If an account matches that email, reset instructions are available in the recovery inbox.'
                  : 'If an account matches that email, reset instructions have been sent.'}
            </p>
            {!reset && mode === 'demo' && (
              <div className="demo-banner">
                <p>
                  Reset instructions are available to an administrator in the private recovery
                  inbox.
                </p>
              </div>
            )}
            <SmoothLink className="btn btn-primary" to="/login">
              Back to sign in
            </SmoothLink>
          </>
        ) : (
          <>
            <p>
              {reset
                ? 'Choose a new password. Reset links expire after 30 minutes.'
                : 'Enter the email you used to create your account.'}
            </p>
            {error && (
              <p className="auth-error" id="recovery-error" role="alert">
                {error}
              </p>
            )}
            {!reset && mode === 'demo' && (
              <aside className="demo-banner recovery-demo-note">
                <strong>Local recovery delivery</strong>
                <p>
                  After requesting a reset, an administrator can open Administration → Recovery
                  inbox to find the reset link. It won’t arrive in your email account.
                </p>
              </aside>
            )}
            <form onSubmit={submit}>
              {reset ? (
                <>
                  <label htmlFor="reset-password">New password</label>
                  <PasswordInput
                    id="reset-password"
                    aria-invalid={!!error}
                    aria-describedby={error ? 'recovery-error' : undefined}
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <label htmlFor="reset-confirm">Confirm new password</label>
                  <PasswordInput
                    id="reset-confirm"
                    aria-invalid={!!error}
                    aria-describedby={error ? 'recovery-error' : undefined}
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                  />
                </>
              ) : (
                <>
                  <label htmlFor="recovery-email">Email address</label>
                  <input
                    id="recovery-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </>
              )}
              <button disabled={busy || (reset && !params.get('token'))}>
                {busy ? 'Please wait…' : reset ? 'Reset password' : 'Send reset instructions'}
              </button>
            </form>
            <div className="auth-switch">
              <SmoothLink to="/login">Back to sign in</SmoothLink>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
