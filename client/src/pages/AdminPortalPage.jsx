import { useEffect, useState } from 'react';
import { apiFetch } from '../api.js';

export function AdminPortalPage() {
  const [settings, setSettings] = useState(null);
  const [careItems, setCareItems] = useState([]);
  const [staffList, setStaffList] = useState([]);

  // New care item
  const [itemName, setItemName] = useState('');
  const [intervalDays, setIntervalDays] = useState(365);
  const [itemDesc, setItemDesc] = useState('');

  // New staff form
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState('staff');

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadAll = async () => {
    try {
      const [settingsRes, careRes, staffRes] = await Promise.all([
        apiFetch('/api/admin/settings'),
        apiFetch('/api/admin/care-items'),
        apiFetch('/api/admin/staff'),
      ]);
      setSettings(settingsRes.settings);
      setCareItems(careRes.items);
      setStaffList(staffRes.staff);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setMessage('Clinic settings updated.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddCareItem = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await apiFetch('/api/admin/care-items', {
        method: 'POST',
        body: JSON.stringify({
          name: itemName,
          defaultIntervalDays: Number(intervalDays),
          description: itemDesc,
        }),
      });
      setItemName('');
      setIntervalDays(365);
      setItemDesc('');
      setMessage('Care item added to catalog.');
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const toggleCareItem = async (item) => {
    try {
      await apiFetch(`/api/admin/care-items/${item._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddStaff = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await apiFetch('/api/admin/staff', {
        method: 'POST',
        body: JSON.stringify({
          name: staffName,
          email: staffEmail,
          password: staffPassword,
          role: staffRole,
        }),
      });
      setStaffName('');
      setStaffEmail('');
      setStaffPassword('');
      setMessage('Staff account created.');
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Clinic Admin Portal</h1>
          <p className="page-subtitle">Configure clinic hours, care-item catalog, and staff accounts</p>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Active Care Items</div>
          <div className="kpi-value">{careItems.filter((c) => c.isActive).length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Staff &amp; Admins</div>
          <div className="kpi-value">{staffList.length}</div>
        </div>
      </div>

      {error && <div className="error">{error}</div>}
      {message && <div className="success">{message}</div>}

      {/* 1. Clinic Settings */}
      {settings && (
        <div className="card">
          <h3>Clinic Hours &amp; Global Reminders</h3>
          <form onSubmit={handleSaveSettings}>
            <div className="grid">
              <div>
                <label htmlFor="clinic-name">Clinic Name</label>
                <input
                  id="clinic-name"
                  value={settings.clinicName}
                  onChange={(e) => setSettings({ ...settings, clinicName: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="open-time">Open Time</label>
                <input
                  id="open-time"
                  type="time"
                  value={settings.operatingHours?.openTime || '09:00'}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      operatingHours: { ...settings.operatingHours, openTime: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label htmlFor="close-time">Close Time</label>
                <input
                  id="close-time"
                  type="time"
                  value={settings.operatingHours?.closeTime || '17:00'}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      operatingHours: { ...settings.operatingHours, closeTime: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label htmlFor="default-days">Default Reminder Days Before</label>
                <input
                  id="default-days"
                  type="number"
                  min="1"
                  max="30"
                  value={settings.globalReminderSettings?.defaultDaysBefore || 3}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      globalReminderSettings: {
                        ...settings.globalReminderSettings,
                        defaultDaysBefore: Number(e.target.value),
                      },
                    })
                  }
                />
              </div>
            </div>
            <button type="submit">Save Clinic Settings</button>
          </form>
        </div>
      )}

      {/* 2. Care-Item Catalog */}
      <div className="card">
        <h3>Preventive Care Catalog</h3>
        <form onSubmit={handleAddCareItem}>
          <div className="grid">
            <div>
              <label htmlFor="care-name">Item Name</label>
              <input
                id="care-name"
                placeholder="e.g., Rabies Booster"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="care-days">Default Interval (days)</label>
              <input
                id="care-days"
                type="number"
                min="1"
                value={intervalDays}
                onChange={(e) => setIntervalDays(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="care-desc">Description</label>
              <input
                id="care-desc"
                value={itemDesc}
                onChange={(e) => setItemDesc(e.target.value)}
              />
            </div>
          </div>
          <button type="submit">Add Care Item</button>
        </form>

        <div style={{ marginTop: 16 }}>
          {careItems.map((item) => (
            <div
              key={item._id}
              className="space-between"
              style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}
            >
              <div>
                <strong>{item.name}</strong> — every {item.defaultIntervalDays} days
                {item.description ? <div className="muted">{item.description}</div> : null}
              </div>
              <button type="button" className="secondary" onClick={() => toggleCareItem(item)}>
                {item.isActive ? 'Active (Disable)' : 'Inactive (Enable)'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Staff Management */}
      <div className="card">
        <h3>Create Staff / Admin Account</h3>
        <form onSubmit={handleAddStaff}>
          <div className="grid">
            <div>
              <label htmlFor="staff-name">Full Name</label>
              <input
                id="staff-name"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="staff-email">Email</label>
              <input
                id="staff-email"
                type="email"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="staff-pass">Password</label>
              <input
                id="staff-pass"
                type="password"
                minLength={6}
                value={staffPassword}
                onChange={(e) => setStaffPassword(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="staff-role">Role</label>
              <select
                id="staff-role"
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value)}
              >
                <option value="staff">Vet / Staff</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>
          <button type="submit">Create Account</button>
        </form>

        <h4 style={{ marginTop: 16 }}>Staff &amp; Admins</h4>
        {staffList.map((u) => (
          <div
            key={u._id}
            className="space-between"
            style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}
          >
            <span>
              {u.name} ({u.email})
            </span>
            <span className="badge">{u.role}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
