import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { CheckCircleIcon, HeartPulseIcon } from '../components/Icons.jsx';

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
    setPassword('Password123!');
  };

  return (
    <div className="auth-split">
      <section className="auth-hero">
        <div className="row" style={{ gap: 10 }}>
          <span className="brand-mark">
            <HeartPulseIcon size={20} />
          </span>
          <strong style={{ fontSize: '1.25rem', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
            PetPulse
          </strong>
        </div>

        <div>
          <h1 className="auth-hero-title">
            Calm, connected veterinary care for every pet.
          </h1>
          <p style={{ color: '#a7f3d0', maxWidth: 420, margin: 0 }}>
            Book clinic visits without double-booking, review vet-approved home care summaries, and
            never miss a preventive vaccine or checkup.
          </p>

          <ul className="auth-feature-list">
            <li className="auth-feature-item">
              <CheckCircleIcon size={18} /> Instant slot locking &amp; appointment tracking
            </li>
            <li className="auth-feature-item">
              <CheckCircleIcon size={18} /> Vet-approved AI home-care visit summaries
            </li>
            <li className="auth-feature-item">
              <CheckCircleIcon size={18} /> Automated preventive care reminders
            </li>
          </ul>
        </div>

        <div style={{ fontSize: '0.84rem', color: '#99f6e4' }}>
          PetPulse Veterinary Clinic Portal
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <h2 style={{ marginBottom: 4 }}>Welcome Back</h2>
          <p className="muted" style={{ marginTop: 0, marginBottom: 20 }}>
            Sign in to access your PetPulse portal
          </p>

          {error && <div className="error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <label htmlFor="email">Email Address</label>
            <input
              id="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <div className="space-between" style={{ marginBottom: 6 }}>
              <label htmlFor="password" style={{ marginBottom: 0 }}>
                Password
              </label>
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                style={{
                  background: 'none',
                  color: 'var(--teal)',
                  padding: 0,
                  minHeight: 'auto',
                  fontSize: '0.82rem',
                }}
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
            />

            <button type="submit" disabled={submitting} style={{ width: '100%' }}>
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p className="muted" style={{ textAlign: 'center', marginTop: 18, marginBottom: 0 }}>
            New pet owner? <Link to="/register">Create an account</Link>
          </p>

          <div className="auth-divider">Quick-fill demo accounts</div>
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
        </div>
      </section>
    </div>
  );
}
