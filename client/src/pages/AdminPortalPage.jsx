import { useEffect, useState } from 'react';
import { apiFetch } from '../api.js';
import {
  CalendarIcon,
  CheckCircleIcon,
  HeartPulseIcon,
  SettingsIcon,
  StethoscopeIcon,
} from '../components/Icons.jsx';

export function AdminPortalPage() {
  const [settings, setSettings] = useState(null);
  const [careItems, setCareItems] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('slots');
  const [doctorFilter, setDoctorFilter] = useState('all');
  const [slotSearch, setSlotSearch] = useState('');
  const [slotStatusFilter, setSlotStatusFilter] = useState('all');
  const [careSearch, setCareSearch] = useState('');
  const [staffSearch, setStaffSearch] = useState('');
  const [savedSettings, setSavedSettings] = useState(null);
  const [pendingAction, setPendingAction] = useState('');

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
      setSavedSettings(settingsRes.settings);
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
    if (!settings.clinicName?.trim()) { setError('Clinic name required hai.'); return; }
    if ((settings.operatingHours?.closeTime || '') <= (settings.operatingHours?.openTime || '')) {
      setError('Clinic close time open time ke baad hona chahiye.'); return;
    }
    setPendingAction('settings');
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setSavedSettings(settings);
      setMessage('Clinic settings updated.');
    } catch (err) {
      setError(err.message);
    } finally { setPendingAction(''); }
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
    if (new Date(slotEnd) <= new Date(slotStart)) { setError('Slot end time start time ke baad hona chahiye.'); return; }
    if (new Date(slotStart) <= new Date()) { setError('Doctor slot future mein hona chahiye.'); return; }
    setPendingAction('create-slot');
    try {
      await apiFetch('/api/slots', {
        method: 'POST',
        body: JSON.stringify({
          staffId: slotStaffId,
          startTime: new Date(slotStart).toISOString(),
          endTime: new Date(slotEnd).toISOString(),
        }),
      });
      setSlotStart('');
      setSlotEnd('');
      setMessage('Doctor availability slot added.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally { setPendingAction(''); }
  };

  const handleDeleteSlot = async (slot) => {
    if (!window.confirm(`Delete ${slot.staffId?.name || 'doctor'} slot on ${new Date(slot.startTime).toLocaleString()}?`)) return;
    setError(''); setMessage(''); setPendingAction(`delete-slot-${slot._id}`);
    try {
      await apiFetch(`/api/slots/${slot._id}`, { method: 'DELETE' });
      setMessage('Slot deleted.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally { setPendingAction(''); }
  };

  const availableSlotsCount = slots.filter(
    (s) => s.status === 'Available' && new Date(s.endTime) > new Date()
  ).length;
  const bookedSlotsCount = slots.filter((s) => s.status === 'Booked').length;
  const activeCareCount = careItems.filter((c) => c.isActive).length;

  const filteredSlots = slots.filter((s) =>
    (doctorFilter === 'all' || s.staffId?._id === doctorFilter) &&
    (slotStatusFilter === 'all' || s.status === slotStatusFilter) &&
    `${s.staffId?.name || ''} ${s.status} ${new Date(s.startTime).toLocaleString()}`.toLowerCase().includes(slotSearch.trim().toLowerCase())
  );
  const filteredCareItems = careItems.filter((item) =>
    `${item.name} ${item.description || ''}`.toLowerCase().includes(careSearch.trim().toLowerCase())
  );
  const filteredStaff = staffList.filter((user) =>
    `${user.name} ${user.email} ${user.role}`.toLowerCase().includes(staffSearch.trim().toLowerCase())
  );
  const settingsDirty = settings && savedSettings && JSON.stringify(settings) !== JSON.stringify(savedSettings);
  const tabIds = ['slots', 'care', 'staff', 'settings'];
  const handleTabKeyDown = (event) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const current = tabIds.indexOf(activeTab);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabIds.length - 1 :
      (current + (event.key === 'ArrowRight' ? 1 : -1) + tabIds.length) % tabIds.length;
    setActiveTab(tabIds[next]);
    requestAnimationFrame(() => document.getElementById(`admin-tab-${tabIds[next]}`)?.focus());
  };

  return (
    <div>
      {/* Admin Command Center Hero */}
      <section className="admin-hero">
        <div className="space-between" style={{ gap: 16 }}>
          <div>
            <h1 className="admin-hero-title">
              {settings?.clinicName || 'Clinic Admin Portal'}
            </h1>
            <p className="admin-hero-sub">
              Manage doctor availability schedules, clinic hours, preventive care catalog &amp; staff
            </p>
            <div className="admin-hero-pills">
              <span className="timeline-hero-pill">
                Hours: {settings?.operatingHours?.openTime || '09:00'} &ndash;{' '}
                {settings?.operatingHours?.closeTime || '17:00'}
              </span>
              <span className="timeline-hero-pill">
                Reminder Lead: {settings?.globalReminderSettings?.defaultDaysBefore || 3} days
              </span>
            </div>
          </div>

          <span
            className="badge"
            style={{
              background: 'rgba(255, 255, 255, 0.94)',
              color: 'var(--pine-deep)',
              padding: '6px 14px',
              fontSize: '0.8rem',
            }}
          >
            <HeartPulseIcon size={14} /> Admin Workspace
          </span>
        </div>
      </section>

      {/* 4-Card KPI Strip */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-card-row">
            <div>
              <div className="kpi-label">Available Slots</div>
              <div className="kpi-value">{availableSlotsCount}</div>
            </div>
            <div className="kpi-icon-well">
              <CalendarIcon size={20} />
            </div>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-card-row">
            <div>
              <div className="kpi-label">Booked Slots</div>
              <div className="kpi-value">{bookedSlotsCount}</div>
            </div>
            <div className="kpi-icon-well" style={{ background: '#fef3c7', color: '#b45309' }}>
              <CheckCircleIcon size={20} />
            </div>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-card-row">
            <div>
              <div className="kpi-label">Active Care Items</div>
              <div className="kpi-value">{activeCareCount}</div>
            </div>
            <div className="kpi-icon-well" style={{ background: '#e0f2fe', color: '#0284c7' }}>
              <HeartPulseIcon size={20} />
            </div>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-card-row">
            <div>
              <div className="kpi-label">Team Members</div>
              <div className="kpi-value">{staffList.length}</div>
            </div>
            <div className="kpi-icon-well">
              <StethoscopeIcon size={20} />
            </div>
          </div>
        </div>
      </div>

      {/* Tabbed Navigation */}
      <div className="admin-tabs" role="tablist" aria-label="Admin sections">
        <button
          type="button"
          id="admin-tab-slots"
          role="tab"
          aria-selected={activeTab === 'slots'}
          aria-controls="admin-panel-slots"
          tabIndex={activeTab === 'slots' ? 0 : -1}
          onKeyDown={handleTabKeyDown}
          className={`admin-tab ${activeTab === 'slots' ? 'active' : ''}`}
          onClick={() => setActiveTab('slots')}
        >
          <CalendarIcon size={16} />
          Doctor Slots
          <span className="admin-tab-count">{slots.length}</span>
        </button>

        <button
          type="button"
          id="admin-tab-care"
          role="tab"
          aria-selected={activeTab === 'care'}
          aria-controls="admin-panel-care"
          tabIndex={activeTab === 'care' ? 0 : -1}
          onKeyDown={handleTabKeyDown}
          className={`admin-tab ${activeTab === 'care' ? 'active' : ''}`}
          onClick={() => setActiveTab('care')}
        >
          <HeartPulseIcon size={16} />
          Care Catalog
          <span className="admin-tab-count">{careItems.length}</span>
        </button>

        <button
          type="button"
          id="admin-tab-staff"
          role="tab"
          aria-selected={activeTab === 'staff'}
          aria-controls="admin-panel-staff"
          tabIndex={activeTab === 'staff' ? 0 : -1}
          onKeyDown={handleTabKeyDown}
          className={`admin-tab ${activeTab === 'staff' ? 'active' : ''}`}
          onClick={() => setActiveTab('staff')}
        >
          <StethoscopeIcon size={16} />
          Team &amp; Staff
          <span className="admin-tab-count">{staffList.length}</span>
        </button>

        <button
          type="button"
          id="admin-tab-settings"
          role="tab"
          aria-selected={activeTab === 'settings'}
          aria-controls="admin-panel-settings"
          tabIndex={activeTab === 'settings' ? 0 : -1}
          onKeyDown={handleTabKeyDown}
          className={`admin-tab ${activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          <SettingsIcon size={16} />
          Clinic Settings
        </button>
      </div>

      {error && <div className="error" role="alert">{error}</div>}
      {message && <div className="success" role="status" aria-live="polite">{message}</div>}

      {loading && activeTab !== 'settings' && (
        <div className="card" role="status" aria-label="Loading admin data">
          <div className="skeleton skeleton-line" style={{ width: '100%', height: 42 }} />
          <div className="skeleton skeleton-line" style={{ width: '70%', height: 42 }} />
        </div>
      )}

      {/* TAB 1: Doctor Availability Slots */}
      {activeTab === 'slots' && (
        <div key="tab-slots" id="admin-panel-slots" role="tabpanel" aria-labelledby="admin-tab-slots">
          <div className="card">
            <h3>Assign Doctor Availability Slot</h3>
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
              <button type="submit" disabled={!slotStaffId || pendingAction === 'create-slot'}>
                {pendingAction === 'create-slot' ? 'Adding...' : 'Add Doctor Slot'}
              </button>
            </form>
          </div>

          <div className="card">
            <div className="space-between" style={{ marginBottom: 14 }}>
              <h3 style={{ marginBottom: 0 }}>Scheduled Doctor Slots</h3>
              <span className="stat-pill">{filteredSlots.length} shown</span>
            </div>

            <div className="toolbar-grid">
              <input aria-label="Search doctor slots" placeholder="Search doctor, status or date..." value={slotSearch} onChange={(e) => setSlotSearch(e.target.value)} />
              <select aria-label="Filter slot status" value={slotStatusFilter} onChange={(e) => setSlotStatusFilter(e.target.value)}>
                <option value="all">All statuses</option><option value="Available">Available</option><option value="Booked">Booked</option>
              </select>
            </div>
            {staffList.length > 0 && (
              <div className="filter-pills">
                <button
                  type="button"
                  className={`filter-pill ${doctorFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setDoctorFilter('all')}
                >
                  All Doctors
                </button>
                {staffList.map((doc) => (
                  <button
                    key={doc._id}
                    type="button"
                    className={`filter-pill ${doctorFilter === doc._id ? 'active' : ''}`}
                    onClick={() => setDoctorFilter(doc._id)}
                  >
                    {doc.name}
                  </button>
                ))}
              </div>
            )}

            {filteredSlots.length === 0 ? (
              <div className="empty-state" style={{ padding: '24px 16px' }}>
                <div className="empty-state-icon">
                  <CalendarIcon size={22} />
                </div>
                <h4>No slots found</h4>
                <p>Use the form above to assign availability windows to any doctor.</p>
              </div>
            ) : (
              filteredSlots.map((s, idx) => (
                <div
                  key={s._id}
                  className="list-row"
                  style={{
                    animation: `slideInRight var(--duration-slow) var(--ease-out) both`,
                    animationDelay: `${idx * 0.03}s`,
                  }}
                >
                  <div className="row" style={{ gap: 12 }}>
                    <div className="staff-avatar">
                      {(s.staffId?.name || 'D').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <strong>{s.staffId?.name || 'Doctor'}</strong>
                      <div className="muted">
                        {new Date(s.startTime).toLocaleString()} &rarr;{' '}
                        {new Date(s.endTime).toLocaleTimeString()}
                      </div>
                    </div>
                  </div>
                  <div className="row">
                    {new Date(s.endTime) <= new Date() && (
                      <span className="badge danger">Past</span>
                    )}
                    <span className={`badge ${s.status === 'Booked' ? 'amber' : ''}`}>
                      {s.status}
                    </span>
                    {s.status !== 'Booked' && (
                      <button type="button" className="danger" disabled={pendingAction === `delete-slot-${s._id}`} onClick={() => handleDeleteSlot(s)}>
                        {pendingAction === `delete-slot-${s._id}` ? 'Deleting...' : 'Delete'}
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Preventive Care Catalog */}
      {activeTab === 'care' && (
        <div key="tab-care" id="admin-panel-care" role="tabpanel" aria-labelledby="admin-tab-care">
          <div className="card">
            <h3>Add Preventive Care Item</h3>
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
          </div>

          <div className="card">
            <h3>Preventive Care Catalog</h3>
            <input aria-label="Search care catalog" placeholder="Search care items..." value={careSearch} onChange={(e) => setCareSearch(e.target.value)} />
            {filteredCareItems.length === 0 ? (
              <div className="muted" style={{ padding: '8px 0' }}>No care items added yet.</div>
            ) : (
              filteredCareItems.map((item, idx) => (
                <div
                  key={item._id}
                  className="list-row"
                  style={{
                    animation: `slideInRight var(--duration-slow) var(--ease-out) both`,
                    animationDelay: `${idx * 0.04}s`,
                    opacity: item.isActive ? 1 : 0.68,
                  }}
                >
                  <div>
                    <div className="row" style={{ gap: 8 }}>
                      <strong>{item.name}</strong>
                      <span className="stat-pill">every {item.defaultIntervalDays} days</span>
                      <span className={`badge ${item.isActive ? '' : 'amber'}`}>
                        {item.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    {item.description && (
                      <div className="muted" style={{ marginTop: 4 }}>{item.description}</div>
                    )}
                  </div>
                  <button type="button" className="secondary" onClick={() => toggleCareItem(item)}>
                    {item.isActive ? 'Disable' : 'Enable'}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Team & Staff Management */}
      {activeTab === 'staff' && (
        <div key="tab-staff" id="admin-panel-staff" role="tabpanel" aria-labelledby="admin-tab-staff">
          <div className="card">
            <h3>Create Staff / Admin Account</h3>
            <form onSubmit={handleAddStaff}>
              <div className="grid">
                <div>
                  <label htmlFor="staff-name">Full Name</label>
                  <input
                    id="staff-name"
                    placeholder="e.g., Dr. Sara Vet"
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
                    placeholder="doctor@petpulse.local"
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
                    placeholder="Min 6 characters"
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
          </div>

          <div className="card">
            <h3>Clinic Team Directory</h3>
            <input aria-label="Search clinic team" placeholder="Search name, email or role..." value={staffSearch} onChange={(e) => setStaffSearch(e.target.value)} />
            {filteredStaff.length === 0 ? (
              <div className="muted" style={{ padding: '8px 0' }}>No staff accounts created yet.</div>
            ) : (
              filteredStaff.map((u, idx) => (
                <div
                  key={u._id}
                  className="list-row"
                  style={{
                    animation: `slideInRight var(--duration-slow) var(--ease-out) both`,
                    animationDelay: `${idx * 0.04}s`,
                  }}
                >
                  <div className="row" style={{ gap: 12 }}>
                    <div className="staff-avatar">
                      {(u.name || 'U').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <strong>{u.name}</strong>
                      <div className="muted">{u.email}</div>
                    </div>
                  </div>
                  <span className={`badge ${u.role === 'admin' ? 'amber' : ''}`}>
                    {u.role.toUpperCase()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Clinic Settings */}
      {activeTab === 'settings' && (
        <div key="tab-settings" id="admin-panel-settings" role="tabpanel" aria-labelledby="admin-tab-settings">
          {loading ? (
            <div className="card">
              <div className="skeleton skeleton-line" style={{ width: '100%', height: 42 }} />
              <div className="skeleton skeleton-line" style={{ width: '60%', height: 42 }} />
            </div>
          ) : (
            settings && (
              <div className="card">
                <div className="space-between" style={{ marginBottom: 12 }}>
                  <h3 style={{ margin: 0 }}>Clinic Hours &amp; Global Reminders</h3>
                  {settingsDirty && <span className="badge amber">Unsaved changes</span>}
                </div>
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
                  <button type="submit" disabled={!settingsDirty || pendingAction === 'settings'}>{pendingAction === 'settings' ? 'Saving...' : 'Save Clinic Settings'}</button>
                </form>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}
