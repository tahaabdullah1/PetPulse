import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { CheckCircleIcon, HeartPulseIcon } from '../components/Icons.jsx';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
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
      await register(name, email, password);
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
          <strong style={{ fontSize: '1.25rem', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
            PetPulse
          </strong>
        </div>

        <div>
          <h1 className="auth-hero-title">
            All of your pet&apos;s health records in one calm place.
          </h1>
          <p style={{ color: '#a7f3d0', maxWidth: 420, margin: 0 }}>
            Create your free Pet Owner account in seconds to register your pets, book clinic
            visits, and track upcoming preventive care.
          </p>

          <ul className="auth-feature-list">
            <li className="auth-feature-item">
              <CheckCircleIcon size={18} /> Digital pet profiles with photos
            </li>
            <li className="auth-feature-item">
              <CheckCircleIcon size={18} /> Plain-language vet-approved summaries
            </li>
            <li className="auth-feature-item">
              <CheckCircleIcon size={18} /> Customizable in-app &amp; email reminders
            </li>
          </ul>
        </div>

        <div style={{ fontSize: '0.84rem', color: '#99f6e4' }}>
          PetPulse Veterinary Clinic Portal
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <h2 style={{ marginBottom: 4 }}>Create Owner Account</h2>
          <p className="muted" style={{ marginTop: 0, marginBottom: 20 }}>
            Get started with your pet health portal
          </p>

          {error && <div className="error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <label htmlFor="name">Full Name</label>
            <input
              id="name"
              type="text"
              placeholder="e.g., Taha Ahmed"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />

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
                Password (min 6 characters)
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
              placeholder="Create a strong password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <button type="submit" disabled={submitting} style={{ width: '100%' }}>
              {submitting ? 'Creating account...' : 'Create Account'}
            </button>
          </form>

          <p className="muted" style={{ textAlign: 'center', marginTop: 18, marginBottom: 0 }}>
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
