import { useEffect, useState } from 'react';
import { apiFetch } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { BellIcon } from '../components/Icons.jsx';

export function RemindersPage() {
  const { user, setUser } = useAuth();
  const [reminders, setReminders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [prefs, setPrefs] = useState({
    inApp: user?.reminderPreferences?.inApp ?? true,
    email: user?.reminderPreferences?.email ?? false,
    whatsapp: user?.reminderPreferences?.whatsapp ?? false,
    phone: user?.phone || '',
    daysBefore: user?.reminderPreferences?.daysBefore ?? 3,
  });
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch('/api/reminders')
      .then((data) => setReminders(data.reminders))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const markRead = async (id) => {
    try {
      await apiFetch(`/api/reminders/${id}/read`, { method: 'PATCH' });
      setReminders((prev) => prev.map((r) => (r._id === id ? { ...r, isRead: true } : r)));
    } catch (err) {
      setError(err.message);
    }
  };

  const savePrefs = async (e) => {
    e.preventDefault();
    setSavedMsg('');
    setError('');
    setSaving(true);
    try {
      const data = await apiFetch('/api/auth/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ ...prefs, daysBefore: Number(prefs.daysBefore) }),
      });
      setUser(data.user);
      setSavedMsg('Preferences saved!');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const unreadCount = reminders.filter((r) => !r.isRead).length;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Reminders &amp; Preferences</h1>
          <p className="page-subtitle">Stay ahead of upcoming appointments and preventive care due dates</p>
        </div>
        {unreadCount > 0 && (
          <span className="badge amber" style={{ fontSize: '0.82rem', padding: '5px 12px' }}>
            {unreadCount} unread
          </span>
        )}
      </div>

      {error && <div className="error">{error}</div>}
      {savedMsg && <div className="success">{savedMsg}</div>}

      <div className="card">
        <h3>Notification Preferences</h3>
        <form onSubmit={savePrefs}>
          <label
            className="row"
            style={{
              fontWeight: 500,
              marginBottom: 10,
              gap: 8,
              cursor: 'pointer',
              padding: '8px 10px',
              borderRadius: 'var(--radius-sm)',
              background: prefs.inApp ? 'var(--badge-bg)' : 'transparent',
              border: `1.5px solid ${prefs.inApp ? 'rgba(15,118,110,0.15)' : 'var(--border)'}`,
              transition: 'all 0.2s ease',
            }}
          >
            <input
              type="checkbox"
              style={{ width: 'auto', minHeight: 'auto', margin: 0 }}
              checked={prefs.inApp}
              onChange={(e) => setPrefs({ ...prefs, inApp: e.target.checked })}
            />
            Enable In-App Reminders
          </label>

          <label
            className="row"
            style={{
              fontWeight: 500,
              marginBottom: 14,
              gap: 8,
              cursor: 'pointer',
              padding: '8px 10px',
              borderRadius: 'var(--radius-sm)',
              background: prefs.email ? 'var(--badge-bg)' : 'transparent',
              border: `1.5px solid ${prefs.email ? 'rgba(15,118,110,0.15)' : 'var(--border)'}`,
              transition: 'all 0.2s ease',
            }}
          >
            <input
              type="checkbox"
              style={{ width: 'auto', minHeight: 'auto', margin: 0 }}
              checked={prefs.email}
              onChange={(e) => setPrefs({ ...prefs, email: e.target.checked })}
            />
            Enable Email Reminders (when clinic SMTP is configured)
          </label>

          <label
            className="row"
            style={{
              fontWeight: 500,
              marginBottom: 14,
              gap: 8,
              cursor: 'pointer',
              padding: '8px 10px',
              borderRadius: 'var(--radius-sm)',
              background: prefs.whatsapp ? 'var(--badge-bg)' : 'transparent',
              border: `1.5px solid ${prefs.whatsapp ? 'rgba(15,118,110,0.15)' : 'var(--border)'}`,
              transition: 'all 0.2s ease',
            }}
          >
            <input
              type="checkbox"
              style={{ width: 'auto', minHeight: 'auto', margin: 0 }}
              checked={prefs.whatsapp}
              onChange={(e) => setPrefs({ ...prefs, whatsapp: e.target.checked })}
            />
            Enable WhatsApp Reminders (via WAHA)
          </label>

          <div className="grid" style={{ maxWidth: 460 }}>
            <div>
              <label htmlFor="wa-phone">WhatsApp Number (with country code)</label>
              <input
                id="wa-phone"
                type="tel"
                placeholder="e.g., 923001234567"
                value={prefs.phone}
                onChange={(e) => setPrefs({ ...prefs, phone: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="days-before">Notify Days Before Due</label>
              <input
                id="days-before"
                type="number"
                min="1"
                max="30"
                value={prefs.daysBefore}
                onChange={(e) => setPrefs({ ...prefs, daysBefore: e.target.value })}
              />
            </div>
          </div>

          <div>
            <button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      </div>

      <div className="card" style={{ animationDelay: '0.08s' }}>
        <h3>Upcoming Alerts</h3>
        {loading ? (
          <div>
            <div className="skeleton skeleton-line" style={{ width: '100%' }} />
            <div className="skeleton skeleton-line" style={{ width: '80%' }} />
            <div className="skeleton skeleton-line" style={{ width: '60%' }} />
          </div>
        ) : reminders.length === 0 ? (
          <div className="empty-state" style={{ padding: '24px 16px' }}>
            <div className="empty-state-icon">
              <BellIcon size={24} />
            </div>
            <h4>All caught up</h4>
            <p>No reminders right now. We will notify you when preventive care is due.</p>
          </div>
        ) : (
          reminders.map((r, idx) => (
            <div
              key={r._id}
              className="list-row"
              style={{
                animationDelay: `${idx * 0.04}s`,
                animation: `slideInRight var(--duration-slow) var(--ease-out) both`,
                opacity: r.isRead ? 0.65 : 1,
              }}
            >
              <div>
                <span className="badge amber" style={{ marginRight: 8 }}>
                  {r.type}
                </span>
                <strong>{r.message}</strong>
                <div className="muted">Due: {new Date(r.dueDate).toLocaleDateString()}</div>
              </div>
              {r.isRead ? (
                <span className="muted" style={{ fontSize: '0.82rem' }}>Read</span>
              ) : (
                <button type="button" className="secondary" onClick={() => markRead(r._id)}>
                  Mark Read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
