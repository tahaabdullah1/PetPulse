import { useEffect, useState } from 'react';
import { apiFetch } from '../api.js';
import { CalendarIcon, SettingsIcon } from '../components/Icons.jsx';

export function AdminPortalPage() {
  const [settings, setSettings] = useState(null);
  const [careItems, setCareItems] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);

  // New care item
  const [itemName, setItemName] = useState('');
  const [intervalDays, setIntervalDays] = useState(365);
  const [itemDesc, setItemDesc] = useState('');

  // New staff form
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState('staff');

  // Doctor availability slot form
  const [slotStaffId, setSlotStaffId] = useState('');
  const [slotStart, setSlotStart] = useState('');
  const [slotEnd, setSlotEnd] = useState('');

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadAll = async () => {
    try {
      const [settingsRes, careRes, staffRes, slotsRes] = await Promise.all([
        apiFetch('/api/admin/settings'),
        apiFetch('/api/admin/care-items'),
        apiFetch('/api/admin/staff'),
        apiFetch('/api/slots?status=all'),
      ]);
      setSettings(settingsRes.settings);
      setCareItems(careRes.items);
      setStaffList(staffRes.staff);
      setSlots(slotsRes.slots);
      if (staffRes.staff.length > 0 && !slotStaffId) {
        const preferred = staffRes.staff.find((u) => u.role === 'staff') || staffRes.staff[0];
        setSlotStaffId(preferred._id);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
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

  const handleCreateSlot = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await apiFetch('/api/slots', {
        method: 'POST',
        body: JSON.stringify({
          staffId: slotStaffId,
          startTime: slotStart,
          endTime: slotEnd,
        }),
      });
      setSlotStart('');
      setSlotEnd('');
      setMessage('Doctor availability slot added.');
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteSlot = async (id) => {
    setError('');
    setMessage('');
    try {
      await apiFetch(`/api/slots/${id}`, { method: 'DELETE' });
      setMessage('Slot deleted.');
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
          <p className="page-subtitle">Configure clinic hours, doctor schedules, care catalog &amp; staff</p>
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
        <div className="kpi-card">
          <div className="kpi-label">Available Slots</div>
          <div className="kpi-value">{slots.filter((s) => s.status === 'Available').length}</div>
        </div>
      </div>

      {error && <div className="error">{error}</div>}
      {message && <div className="success">{message}</div>}

      {/* 1. Doctor Availability Slots */}
      <div className="card">
        <h3>Doctor Availability Slots</h3>
        <form onSubmit={handleCreateSlot}>
          <div className="grid">
            <div>
              <label htmlFor="slot-doctor">Select Doctor / Staff</label>
              <select
                id="slot-doctor"
                value={slotStaffId}
                onChange={(e) => setSlotStaffId(e.target.value)}
                required
              >
                {staffList.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="admin-slot-start">Start Time</label>
              <input
                id="admin-slot-start"
                type="datetime-local"
                value={slotStart}
                onChange={(e) => setSlotStart(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="admin-slot-end">End Time</label>
              <input
                id="admin-slot-end"
                type="datetime-local"
                value={slotEnd}
                onChange={(e) => setSlotEnd(e.target.value)}
                required
              />
            </div>
          </div>
          <button type="submit" disabled={!slotStaffId}>
            Add Doctor Slot
          </button>
        </form>

        <h4 className="section-title" style={{ marginTop: 20 }}>
          <CalendarIcon size={16} /> Scheduled Doctor Slots
        </h4>
        {slots.length === 0 ? (
          <div className="muted" style={{ padding: '8px 0' }}>No doctor slots scheduled yet.</div>
        ) : (
          slots.map((s, idx) => (
            <div
              key={s._id}
              className="list-row"
              style={{
                animation: `slideInRight var(--duration-slow) var(--ease-out) both`,
                animationDelay: `${idx * 0.03}s`,
              }}
            >
              <div>
                <strong>{s.staffId?.name || 'Doctor'}</strong>
                <div className="muted">
                  {new Date(s.startTime).toLocaleString()} &rarr;{' '}
                  {new Date(s.endTime).toLocaleTimeString()}
                </div>
              </div>
              <div className="row">
                <span className={`badge ${s.status === 'Booked' ? 'amber' : ''}`}>{s.status}</span>
                {s.status !== 'Booked' && (
                  <button type="button" className="danger" onClick={() => handleDeleteSlot(s._id)}>
                    Delete
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* 2. Clinic Settings */}
      {loading ? (
        <div className="card">
          <div className="skeleton skeleton-line" style={{ width: '100%', height: 42 }} />
          <div className="skeleton skeleton-line" style={{ width: '60%', height: 42 }} />
        </div>
      ) : settings && (
        <div className="card" style={{ animationDelay: '0.06s' }}>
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

      {/* 3. Care-Item Catalog */}
      <div className="card" style={{ animationDelay: '0.1s' }}>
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
                placeholder="Optional description"
              />
            </div>
          </div>
          <button type="submit">Add Care Item</button>
        </form>

        <div style={{ marginTop: 18 }}>
          {careItems.length === 0 ? (
            <div className="muted" style={{ padding: '8px 0' }}>No care items added yet.</div>
          ) : (
            careItems.map((item, idx) => (
              <div
                key={item._id}
                className="list-row"
                style={{
                  animation: `slideInRight var(--duration-slow) var(--ease-out) both`,
                  animationDelay: `${idx * 0.04}s`,
                }}
              >
                <div>
                  <strong>{item.name}</strong>
                  <span className="stat-pill" style={{ marginLeft: 8 }}>
                    every {item.defaultIntervalDays} days
                  </span>
                  {item.description && <div className="muted" style={{ marginTop: 2 }}>{item.description}</div>}
                </div>
                <button type="button" className="secondary" onClick={() => toggleCareItem(item)}>
                  {item.isActive ? 'Active (Disable)' : 'Inactive (Enable)'}
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 4. Staff Management */}
      <div className="card" style={{ animationDelay: '0.14s' }}>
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
                autoComplete="new-password"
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

        <h4 className="section-title" style={{ marginTop: 18 }}>
          <SettingsIcon size={16} /> Staff &amp; Admins
        </h4>
        {staffList.length === 0 ? (
          <div className="muted" style={{ padding: '8px 0' }}>No staff accounts created yet.</div>
        ) : (
          staffList.map((u, idx) => (
            <div
              key={u._id}
              className="list-row"
              style={{
                animation: `slideInRight var(--duration-slow) var(--ease-out) both`,
                animationDelay: `${idx * 0.04}s`,
              }}
            >
              <div>
                <strong>{u.name}</strong>
                <span className="muted" style={{ marginLeft: 6 }}>({u.email})</span>
              </div>
              <span className="badge">{u.role}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
