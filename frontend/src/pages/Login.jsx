import PasswordInput from '../components/PasswordInput';
import useSmoothNavigate from '../hooks/useSmoothNavigate';
import SmoothLink from '../components/SmoothLink';
import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { login } = useAuth();
  const navigate = useSmoothNavigate();
  const location = useLocation();

  const [form, setForm] = useState({
    email: location.state?.email || '',
    password: '',
  });

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const { user } = await login(form.email, form.password);
      const from = location.state?.from;
      const destination =
        user.role === 'admin'
          ? '/admin'
          : typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')
            ? from
            : '/';
      navigate(destination, {
        replace: true,
        state: location.state?.rentalDates
          ? { rentalDates: location.state.rentalDates }
          : undefined,
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <div className="auth-card">
        <span className="auth-eyebrow">WELCOME BACK</span>
        <h1>Sign in to MotorHub</h1>
        <p>Access your account and manage your vehicles.</p>

        {error && (
          <div className="auth-error" role="alert" id="login-error">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <label htmlFor="login-email">Email Address</label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            name="email"
            placeholder="you@example.com"
            value={form.email}
            onChange={handleChange}
            required
          />

          <label htmlFor="login-password">Password</label>
          <PasswordInput
            id="login-password"
            type="password"
            autoComplete="current-password"
            aria-invalid={!!error}
            aria-describedby={error ? 'login-error' : undefined}
            name="password"
            placeholder="Enter your password"
            value={form.password}
            onChange={handleChange}
            required
          />

          <SmoothLink to="/forgot-password" className="forgot-link">
            Forgot password?
          </SmoothLink>
          <button type="submit" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="auth-switch">
          Don’t have an account? <SmoothLink to="/register">Create one</SmoothLink>
        </div>
      </div>
    </main>
  );
}
