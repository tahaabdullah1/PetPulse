import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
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
  const [filter, setFilter] = useState('unread');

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
  const reminderGroups = useMemo(() => {
    const startOfToday = new Date(); startOfToday.setHours(0,0,0,0);
    const endOfToday = new Date(startOfToday); endOfToday.setDate(endOfToday.getDate()+1);
    const visible = reminders.filter((r) => filter === 'all' || (filter === 'unread' ? !r.isRead : new Date(r.dueDate) >= startOfToday));
    const sorted = [...visible].sort((a,b) => new Date(a.dueDate)-new Date(b.dueDate));
    return [
      ['Overdue', sorted.filter((r) => new Date(r.dueDate) < startOfToday)],
      ['Due Today', sorted.filter((r) => new Date(r.dueDate) >= startOfToday && new Date(r.dueDate) < endOfToday)],
      ['Upcoming', sorted.filter((r) => new Date(r.dueDate) >= endOfToday)],
    ].filter(([, items]) => items.length);
  }, [reminders, filter]);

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

      {error && <div className="error" role="alert">{error}</div>}
      {savedMsg && <div className="success" role="status" aria-live="polite">{savedMsg}</div>}

      <div className="card" style={{ animationDelay: '0.08s' }}>
        <div className="space-between" style={{ marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Alerts</h3>
          <Link to="/owner/book" className="btn secondary">Book Appointment</Link>
        </div>
        <div className="filter-pills" aria-label="Reminder filter">
          {[['unread','Unread'],['upcoming','Upcoming'],['all','All']].map(([value,label]) => (
            <button key={value} type="button" className={`filter-pill ${filter === value ? 'active' : ''}`} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>
          ))}
        </div>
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
          reminderGroups.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px 16px' }}>
              <div className="empty-state-icon"><BellIcon size={24} /></div>
              <h4>Is filter mein koi reminder nahi</h4>
              <p>All filter select karke purane reminders bhi dekh sakte hain.</p>
            </div>
          ) : reminderGroups.map(([group, items]) => (
            <section key={group} aria-label={`${group} reminders`}>
              <h4 className="section-title">{group}</h4>
              {items.map((r, idx) => (
                <div key={r._id} className="list-row" style={{ animationDelay: `${idx * 0.04}s`, animation: 'slideInRight var(--duration-slow) var(--ease-out) both', opacity: r.isRead ? 0.65 : 1 }}>
                  <div>
                    <span className="badge amber" style={{ marginRight: 8 }}>{r.type}</span>
                    <strong>{r.message}</strong>
                    <div className="muted">Due: {new Date(r.dueDate).toLocaleDateString()}</div>
                  </div>
                  <div className="row">
                    <Link to="/owner/book" className="btn secondary">Book</Link>
                    {r.isRead ? <span className="muted" style={{ fontSize: '0.82rem' }}>Read</span> : (
                      <button type="button" className="secondary" onClick={() => markRead(r._id)}>Mark Read</button>
                    )}
                  </div>
                </div>
              ))}
            </section>
          ))
        )}
      </div>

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
            Enable Email Reminders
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
            Enable WhatsApp Reminders
          </label>

          <div className="grid" style={{ maxWidth: 460 }}>
            {prefs.whatsapp && (
            <div>
              <label htmlFor="wa-phone">WhatsApp Number (with country code)</label>
              <input
                id="wa-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                pattern="[+0-9][0-9 ()-]{7,19}"
                placeholder="e.g., 923001234567"
                value={prefs.phone}
                onChange={(e) => setPrefs({ ...prefs, phone: e.target.value })}
                required
                aria-describedby="wa-phone-help"
              />
              <div id="wa-phone-help" className="muted field-help">Country code ke saath number likhein, maslan 92 se shuru karein.</div>
            </div>
            )}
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

    </div>
  );
}
