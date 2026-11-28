import { useEffect, useState } from 'react';
import { apiFetch } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

export function RemindersPage() {
  const { user, setUser } = useAuth();
  const [reminders, setReminders] = useState([]);
  const [prefs, setPrefs] = useState({
    inApp: user?.reminderPreferences?.inApp ?? true,
    email: user?.reminderPreferences?.email ?? false,
    daysBefore: user?.reminderPreferences?.daysBefore ?? 3,
  });
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/api/reminders')
      .then((data) => setReminders(data.reminders))
      .catch((err) => setError(err.message));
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
    try {
      const data = await apiFetch('/api/auth/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ ...prefs, daysBefore: Number(prefs.daysBefore) }),
      });
      setUser(data.user);
      setSavedMsg('Preferences saved!');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Reminders &amp; Preferences</h1>
          <p className="page-subtitle">Stay ahead of upcoming appointments and preventive care due dates</p>
        </div>
      </div>

      {error && <div className="error">{error}</div>}
      {savedMsg && <div className="success">{savedMsg}</div>}

      <div className="card">
        <h3>Notification Preferences</h3>
        <form onSubmit={savePrefs}>
          <label className="row" style={{ fontWeight: 500, marginBottom: 10 }}>
            <input
              type="checkbox"
              style={{ width: 'auto', minHeight: 'auto', margin: 0 }}
              checked={prefs.inApp}
              onChange={(e) => setPrefs({ ...prefs, inApp: e.target.checked })}
            />
            Enable In-App Reminders
          </label>

          <label className="row" style={{ fontWeight: 500, marginBottom: 14 }}>
            <input
              type="checkbox"
              style={{ width: 'auto', minHeight: 'auto', margin: 0 }}
              checked={prefs.email}
              onChange={(e) => setPrefs({ ...prefs, email: e.target.checked })}
            />
            Enable Email Reminders (when clinic SMTP is configured)
          </label>

          <label htmlFor="days-before">Notify Me Days Before Due Date</label>
          <input
            id="days-before"
            type="number"
            min="1"
            max="30"
            value={prefs.daysBefore}
            onChange={(e) => setPrefs({ ...prefs, daysBefore: e.target.value })}
            style={{ maxWidth: 160 }}
          />

          <div>
            <button type="submit">Save Preferences</button>
          </div>
        </form>
      </div>

      <div className="card">
        <h3>Upcoming Alerts</h3>
        {reminders.length === 0 ? (
          <div className="muted">No reminders right now.</div>
        ) : (
          reminders.map((r) => (
            <div key={r._id} className="list-row">
              <div>
                <span className="badge amber" style={{ marginRight: 8 }}>
                  {r.type}
                </span>
                <strong>{r.message}</strong>
                <div className="muted">Due: {new Date(r.dueDate).toLocaleDateString()}</div>
              </div>
              {r.isRead ? (
                <span className="muted">Read</span>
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
