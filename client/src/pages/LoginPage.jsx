import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { CheckCircleIcon, HeartPulseIcon } from '../components/Icons.jsx';
import { GoogleSignInButton } from '../components/GoogleSignInButton.jsx';

const DEMO_ACCOUNTS_ENABLED = import.meta.env.VITE_ENABLE_DEMO_ACCOUNTS === 'true';
const DEMO_ACCOUNT_PASSWORD = import.meta.env.VITE_DEMO_ACCOUNT_PASSWORD || 'Password123!';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      const dest =
        user.role === 'admin' ? '/admin' : user.role === 'staff' ? '/staff' : '/owner';
      navigate(dest);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail) => {
    setEmail(demoEmail);
    setPassword(DEMO_ACCOUNT_PASSWORD);
  };

  return (
    <div className="auth-split">
      <section className="auth-hero">
        <div className="row" style={{ gap: 10 }}>
          <span className="brand-mark">
            <HeartPulseIcon size={20} />
          </span>
          <strong style={{ fontSize: '1.15rem', fontFamily: 'Outfit, sans-serif', letterSpacing: '-0.02em' }}>
            PetPulse
          </strong>
        </div>

        <div>
          <h1 className="auth-hero-title">
            Calm, connected<br />
            veterinary care<br />
            for every pet.
          </h1>
          <p style={{ color: '#a7f3d0', maxWidth: 400, margin: 0, fontSize: '0.95rem', lineHeight: 1.6 }}>
            Book clinic visits without double-booking, review vet-approved home care summaries, and
            never miss a preventive vaccine or checkup.
          </p>

          <ul className="auth-feature-list">
            <li className="auth-feature-item">
              <CheckCircleIcon size={17} /> Instant slot locking &amp; appointment tracking
            </li>
            <li className="auth-feature-item">
              <CheckCircleIcon size={17} /> Vet-approved AI home-care visit summaries
            </li>
            <li className="auth-feature-item">
              <CheckCircleIcon size={17} /> Automated preventive care reminders
            </li>
          </ul>
        </div>

        <div style={{ fontSize: '0.8rem', color: 'rgba(153, 246, 228, 0.7)', fontWeight: 500 }}>
          PetPulse Veterinary Clinic Portal
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-mobile-brand"><span className="brand-mark"><HeartPulseIcon size={18} /></span> PetPulse</div>
          <div className="auth-card-badge">
            <HeartPulseIcon size={13} /> Clinic Portal Access
          </div>
          <h2 style={{ marginBottom: 4 }}>Welcome Back</h2>
          <p className="muted" style={{ marginTop: 0, marginBottom: 22 }}>
            Sign in to manage pets, visits, or clinic schedules
          </p>

          {error && <div className="error" role="alert">{error}</div>}

          <form onSubmit={handleSubmit}>
            <label htmlFor="email">Email Address</label>
            <input
              id="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />

            <div className="space-between" style={{ marginBottom: 5 }}>
              <label htmlFor="password" style={{ marginBottom: 0 }}>
                Password
              </label>
              <button
                type="button"
                className="password-toggle"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                aria-controls="password"
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />

            <button
              type="submit"
              disabled={submitting}
              style={{ width: '100%', marginTop: 4, minHeight: 46 }}
            >
              {submitting ? (
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="btn-spinner" />
                  Signing in...
                </span>
              ) : (
                'Sign In to Portal'
              )}
            </button>
          </form>

          <div className="auth-divider">or</div>
          <GoogleSignInButton
            onSuccess={(user) => {
              const dest =
                user.role === 'admin' ? '/admin' : user.role === 'staff' ? '/staff' : '/owner';
              navigate(dest);
            }}
            onError={(msg) => setError(msg)}
          />

          <p className="muted" style={{ textAlign: 'center', marginTop: 18, marginBottom: 0 }}>
            New pet owner? <Link to="/register">Create an account</Link>
          </p>

          {DEMO_ACCOUNTS_ENABLED && (
          <details className="demo-details">
            <summary>Demo accounts (presentation only)</summary>
            <p className="muted">Ye accounts sirf demo ke liye hain. Real clinic deployment mein inhein disable karna chahiye.</p>
          <div className="demo-grid">
            <button type="button" className="demo-btn" onClick={() => fillDemo('owner@petpulse.local')}>
              Owner
            </button>
            <button type="button" className="demo-btn" onClick={() => fillDemo('vet@petpulse.local')}>
              Vet / Staff
            </button>
            <button type="button" className="demo-btn" onClick={() => fillDemo('admin@petpulse.local')}>
              Admin
            </button>
          </div>
          </details>
          )}
        </div>
      </section>
    </div>
  );
}
