import PasswordInput from '../components/PasswordInput';
import useSmoothNavigate from '../hooks/useSmoothNavigate';
import SmoothLink from '../components/SmoothLink';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';

export default function Register() {
  const { register } = useAuth();
  const navigate = useSmoothNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
  });

  const [fieldErrors, setFieldErrors] = useState({});
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setFieldErrors((errors) => ({ ...errors, [e.target.name]: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    setLoading(true);

    if (form.password.length < 8) {
      setFieldErrors({ password: 'Password must be at least 8 characters.' });
      setLoading(false);
      return;
    }
    if (new TextEncoder().encode(form.password).length > 72) {
      setFieldErrors({ password: 'Password is too long. Please choose a shorter password.' });
      setLoading(false);
      return;
    }

    // Validate phone number if provided
    if (form.phone && !/^\+?\d{10,15}$/.test(form.phone.replace(/[\s()-]/g, ''))) {
      setFieldErrors({ phone: 'Please enter a valid phone number (10?15 digits).' });
      setLoading(false);
      return;
    }

    try {
      await register(form);
      setDone(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (done)
    return (
      <main className="auth-page">
        <section className="auth-card">
          <span className="auth-eyebrow">YOUR NEXT STEP</span>
          <h1>Continue to sign in</h1>
          <p role="status">
            If this email can be used, your account is ready. Sign in with your details. If you
            already have an account and forgot the password, use password recovery.
          </p>
          <button
            className="btn btn-primary"
            onClick={() => navigate('/login', { state: { email: form.email } })}
          >
            Go to sign in
          </button>
          <div className="auth-switch">
            <SmoothLink to="/forgot-password">Forgot password?</SmoothLink>
          </div>
        </section>
      </main>
    );
  return (
    <main className="auth-page">
      <div className="auth-card">
        <span className="auth-eyebrow">JOIN MOTORHUB</span>
        <h1>Create your account</h1>
        <p>Buy, sell and rent vehicles in one place.</p>

        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <label htmlFor="register-name">Full Name</label>
          <input
            id="register-name"
            autoComplete="name"
            name="name"
            placeholder="Your full name"
            value={form.name}
            onChange={handleChange}
            required
          />

          <label htmlFor="register-email">Email Address</label>
          <input
            id="register-email"
            autoComplete="email"
            type="email"
            name="email"
            placeholder="you@example.com"
            value={form.email}
            onChange={handleChange}
            required
          />

          <label htmlFor="register-phone">Phone Number (optional)</label>
          <input
            id="register-phone"
            type="tel"
            name="phone"
            autoComplete="tel"
            aria-invalid={!!fieldErrors.phone}
            aria-describedby={fieldErrors.phone ? 'phone-error' : undefined}
            placeholder="Your phone number"
            value={form.phone}
            onChange={handleChange}

            maxLength="30"
          />

          {fieldErrors.phone && (
            <p id="phone-error" className="field-error" role="alert">
              {fieldErrors.phone}
            </p>
          )}
          <label htmlFor="register-password">Password</label>
          <PasswordInput
            id="register-password"
            type="password"
            autoComplete="new-password"
            name="password"
            placeholder="At least 8 characters"
            aria-invalid={!!fieldErrors.password}
            aria-describedby={
              fieldErrors.password ? 'password-help password-error' : 'password-help'
            }
            value={form.password}
            onChange={handleChange}
            minLength={8}
            required
          />

          {fieldErrors.password && (
            <p id="password-error" className="field-error" role="alert">
              {fieldErrors.password}
            </p>
          )}
          <p id="password-help" style={{ fontSize: '13px', margin: '4px 0' }}>
            Use at least 8 characters.
          </p>

          <button type="submit" disabled={loading}>
            {loading ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <div className="auth-switch">
          Already have an account? <SmoothLink to="/login">Sign in</SmoothLink>
        </div>
      </div>
    </main>
  );
}
