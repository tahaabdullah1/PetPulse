import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { CheckCircleIcon, HeartPulseIcon } from '../components/Icons.jsx';
import { GoogleSignInButton } from '../components/GoogleSignInButton.jsx';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await register(name, email, password, phone);
      navigate('/owner');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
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
            All of your pet&apos;s<br />
            health records in<br />
            one calm place.
          </h1>
          <p style={{ color: '#a7f3d0', maxWidth: 400, margin: 0, fontSize: '0.95rem', lineHeight: 1.6 }}>
            Create your free Pet Owner account in seconds to register your pets, book clinic
            visits, and track upcoming preventive care.
          </p>

          <ul className="auth-feature-list">
            <li className="auth-feature-item">
              <CheckCircleIcon size={17} /> Digital pet profiles with photos
            </li>
            <li className="auth-feature-item">
              <CheckCircleIcon size={17} /> Plain-language vet-approved summaries
            </li>
            <li className="auth-feature-item">
              <CheckCircleIcon size={17} /> Customizable in-app &amp; email reminders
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
            <HeartPulseIcon size={13} /> Pet Owner Onboarding
          </div>
          <h2 style={{ marginBottom: 4 }}>Create Owner Account</h2>
          <p className="muted" style={{ marginTop: 0, marginBottom: 22 }}>
            Get started with your pet health portal
          </p>

          {error && <div className="error" role="alert">{error}</div>}

          <form onSubmit={handleSubmit}>
            <label htmlFor="name">Full Name</label>
            <input
              id="name"
              type="text"
              placeholder="e.g., Taha Ahmed"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoComplete="name"
            />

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

            <label htmlFor="phone">WhatsApp Number (optional)</label>
            <input
              id="phone"
              type="tel"
              inputMode="tel"
              pattern="[+0-9][0-9 ()-]{7,19}"
              placeholder="e.g., 03001234567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              autoComplete="tel"
            />

            <div className="space-between" style={{ marginBottom: 5 }}>
              <label htmlFor="password" style={{ marginBottom: 0 }}>
                Password (min 6 characters)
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
              placeholder="Create a strong password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="new-password"
            />

            <button
              type="submit"
              disabled={submitting}
              style={{ width: '100%', marginTop: 4, minHeight: 46 }}
            >
              {submitting ? (
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="btn-spinner" />
                  Creating account...
                </span>
              ) : (
                'Create Account'
              )}
            </button>
          </form>

          <div className="auth-divider">or</div>
          <GoogleSignInButton
            label="Sign up with Google"
            onSuccess={(user) => {
              const dest = user.role === 'admin' ? '/admin' : user.role === 'staff' ? '/staff' : '/owner';
              navigate(dest);
            }}
            onError={(msg) => setError(msg)}
          />

          <p className="muted" style={{ textAlign: 'center', marginTop: 18, marginBottom: 0 }}>
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
