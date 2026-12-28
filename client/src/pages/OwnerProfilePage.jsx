import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

export function OwnerProfilePage() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    address: user?.address || '',
  });
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const saveProfile = async (e) => {
    e.preventDefault();
    setSavedMsg('');
    setError('');
    setSaving(true);
    try {
      const data = await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify(form),
      });
      setUser(data.user);
      setForm({ name: data.user.name, phone: data.user.phone, address: data.user.address });
      setSavedMsg('Profile saved!');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Profile</h1>
          <p className="page-subtitle">
            Your saved contact details. Appointment confirmations are sent to this email and WhatsApp number.
          </p>
        </div>
      </div>

      {error && <div className="error" role="alert">{error}</div>}
      {savedMsg && <div className="success" role="status" aria-live="polite">{savedMsg}</div>}

      <div className="card">
        <h3>Owner Details</h3>
        <form onSubmit={saveProfile}>
          <div className="grid" style={{ maxWidth: 640 }}>
            <div>
              <label htmlFor="profile-name">Full Name</label>
              <input
                id="profile-name"
                type="text"
                autoComplete="name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div>
              <label htmlFor="profile-email">Email Address</label>
              <input id="profile-email" type="email" value={user?.email || ''} readOnly disabled />
              <div className="muted field-help">This is your login email, so it cannot be changed here.</div>
            </div>
            <div>
              <label htmlFor="profile-phone">WhatsApp Number</label>
              <input
                id="profile-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                pattern="[+0-9][0-9 ()-]{7,19}"
                placeholder="e.g., 03001234567"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                aria-describedby="profile-phone-help"
              />
              <div id="profile-phone-help" className="muted field-help">
                Booking confirmations and WhatsApp reminders go to this number. A 03xx number is saved in international format automatically.
              </div>
            </div>
            <div>
              <label htmlFor="profile-address">Address</label>
              <input
                id="profile-address"
                type="text"
                autoComplete="street-address"
                placeholder="House, street, area, city"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
          </div>

          <div className="muted" style={{ margin: '10px 0 14px' }}>
            Account type: {user?.role}
            {user?.createdAt ? ` • Member since ${new Date(user.createdAt).toLocaleDateString()}` : ''}
            {' • '}
            <Link to="/owner/reminders">Reminder settings</Link>
          </div>

          <button type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
      </div>
    </div>
  );
}
