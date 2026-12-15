import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../api.js';
import { CalendarIcon, StethoscopeIcon } from '../components/Icons.jsx';
import { SummaryPreview } from '../components/SummaryContent.jsx';

export function StaffQueuePage() {
  const [appointments, setAppointments] = useState([]);
  const [slots, setSlots] = useState([]);
  const [careItems, setCareItems] = useState([]);
  const [visitsByAppt, setVisitsByAppt] = useState({});
  const [activeAppt, setActiveAppt] = useState(null);
  const [loading, setLoading] = useState(true);

  // New slot form
  const [slotStart, setSlotStart] = useState('');
  const [slotEnd, setSlotEnd] = useState('');

  // Visit editor form
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [medName, setMedName] = useState('');
  const [medInstr, setMedInstr] = useState('');
  const [medications, setMedications] = useState([]);
  const [selectedCareId, setSelectedCareId] = useState('');
  const [careConfirmed, setCareConfirmed] = useState(true);
  const [preventiveCare, setPreventiveCare] = useState([]);
  const [ownerSummary, setOwnerSummary] = useState('');

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [generating, setGenerating] = useState(false);
  const [savedClinicalNotes, setSavedClinicalNotes] = useState('');
  const [lastGeneratedSummary, setLastGeneratedSummary] = useState('');
  const [previousSummary, setPreviousSummary] = useState('');
  const [generationSource, setGenerationSource] = useState('');
  const [showApproveConfirm, setShowApproveConfirm] = useState(false);
  const [approving, setApproving] = useState(false);
  const editorRef = useRef(null);

  const loadAll = async () => {
    try {
      const [apptsRes, slotsRes, careRes, visitsRes] = await Promise.all([
        apiFetch('/api/appointments'),
        apiFetch('/api/slots?status=all'),
        apiFetch('/api/admin/care-items'),
        apiFetch('/api/visits'),
      ]);
      setAppointments(apptsRes.appointments);
      setSlots(slotsRes.slots);
      setCareItems(careRes.items);
      if (careRes.items.length > 0 && !selectedCareId) {
        setSelectedCareId(careRes.items[0]._id);
      }

      const map = {};
      for (const v of visitsRes.visits) {
        map[v.appointmentId] = v;
      }
      setVisitsByAppt(map);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateSlot = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await apiFetch('/api/slots', {
        method: 'POST',
        body: JSON.stringify({ startTime: slotStart, endTime: slotEnd }),
      });
      setSlotStart('');
      setSlotEnd('');
      setMessage('Availability slot created.');
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteSlot = async (id) => {
    setError('');
    try {
      await apiFetch(`/api/slots/${id}`, { method: 'DELETE' });
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleConfirmAppt = async (id) => {
    setError('');
    try {
      await apiFetch(`/api/appointments/${id}/confirm`, { method: 'PATCH' });
      setMessage('Appointment confirmed.');
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const openVisitEditor = (appt) => {
    setActiveAppt(appt);
    const existing = visitsByAppt[appt._id];
    if (existing) {
      setClinicalNotes(existing.clinicalNotes || '');
      setSavedClinicalNotes(existing.clinicalNotes || '');
      setMedications(existing.medications || []);
      setPreventiveCare(existing.preventiveCare || []);
      const summary = existing.ownerSummary || existing.aiSummaryDraft || '';
      setOwnerSummary(summary);
      setLastGeneratedSummary(summary);
    } else {
      setClinicalNotes('');
      setSavedClinicalNotes('');
      setMedications([]);
      setPreventiveCare([]);
      setOwnerSummary('');
      setLastGeneratedSummary('');
    }
    setPreviousSummary('');
    setGenerationSource('');
    setShowApproveConfirm(false);
    requestAnimationFrame(() => editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const addMedication = () => {
    if (!medName.trim()) return;
    setMedications((prev) => [...prev, { name: medName.trim(), instructions: medInstr.trim() }]);
    setMedName('');
    setMedInstr('');
  };

  const addCareItem = () => {
    const item = careItems.find((c) => c._id === selectedCareId);
    if (!item) return;
    setPreventiveCare((prev) => [
      ...prev,
      {
        carePlanItemId: item._id,
        itemName: item.name,
        intervalDays: item.defaultIntervalDays,
        confirmedByVet: careConfirmed,
      },
    ]);
  };

  const handleSaveVisit = async (e) => {
    e.preventDefault();
    if (!activeAppt) return;
    setError('');
    setMessage('');
    try {
      const existing = visitsByAppt[activeAppt._id];
      if (existing) {
        await apiFetch(`/api/visits/${existing._id}`, {
          method: 'PATCH',
          body: JSON.stringify({ clinicalNotes, medications, ownerSummary }),
        });
        setSavedClinicalNotes(clinicalNotes);
        setLastGeneratedSummary(ownerSummary);
        setMessage('Visit record updated.');
      } else {
        await apiFetch('/api/visits', {
          method: 'POST',
          body: JSON.stringify({
            appointmentId: activeAppt._id,
            clinicalNotes,
            medications,
            preventiveCare,
          }),
        });
        setSavedClinicalNotes(clinicalNotes);
        setMessage('Visit recorded! Now you can generate & approve the AI summary.');
      }
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleGenerateAI = async (visitId) => {
    const summaryEdited = ownerSummary.trim() && ownerSummary !== lastGeneratedSummary;
    if (summaryEdited && !window.confirm('Replace your edited summary with a new AI draft? You can undo after generation.')) {
      return;
    }
    setError('');
    setMessage('');
    setGenerating(true);
    try {
      if (clinicalNotes !== savedClinicalNotes) {
        await apiFetch(`/api/visits/${visitId}`, {
          method: 'PATCH',
          body: JSON.stringify({ clinicalNotes, medications, ownerSummary }),
        });
        setSavedClinicalNotes(clinicalNotes);
      }
      const res = await apiFetch(`/api/visits/${visitId}/generate-summary`, { method: 'POST' });
      setPreviousSummary(ownerSummary);
      const generated = res.visit.ownerSummary || '';
      setOwnerSummary(generated);
      setLastGeneratedSummary(generated);
      setGenerationSource(res.usedFallback ? 'Structured fallback' : 'Gemini AI');
      setMessage(
        res.usedFallback
          ? 'Generated structured summary (Gemini fallback used). Review & approve below.'
          : 'Gemini AI summary generated! Review & approve below.'
      );
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const handleApproveVisit = async (visitId) => {
    if (ownerSummary.trim().length < 20) {
      setError('Approve karne se pehle mukammal summary likhein ya generate karein.');
      return;
    }
    setError('');
    setMessage('');
    setApproving(true);
    try {
      await apiFetch(`/api/visits/${visitId}/approve`, {
        method: 'PATCH',
        body: JSON.stringify({ ownerSummary }),
      });
      setShowApproveConfirm(false);
      setMessage('Visit approved and published to the Pet Owner timeline!');
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setApproving(false);
    }
  };

  const handleRunReminders = async () => {
    setError('');
    setMessage('');
    try {
      const res = await apiFetch('/api/reminders/run', { method: 'POST' });
      setMessage(`Reminder sweep finished: ${res.createdCount} new reminder(s) created.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const activeVisit = activeAppt ? visitsByAppt[activeAppt._id] : null;
  const bookedCount = appointments.filter((a) => a.status === 'Booked').length;
  const completedCount = appointments.filter((a) => a.status === 'Completed').length;
  const openSlots = slots.filter((s) => s.status === 'Available').length;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Vet / Staff Portal</h1>
          <p className="page-subtitle">Manage clinic slots, daily queue, clinical notes &amp; AI summaries</p>
        </div>
        <button type="button" className="secondary" onClick={handleRunReminders}>
          Run Reminder Sweep
        </button>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Booked Queue</div>
          <div className="kpi-value">{bookedCount}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Completed Visits</div>
          <div className="kpi-value">{completedCount}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Open Slots</div>
          <div className="kpi-value">{openSlots}</div>
        </div>
      </div>

      {error && <div className="error">{error}</div>}
      {message && <div className="success">{message}</div>}

      {/* 1. Appointment Queue */}
      <div className="card">
        <h3>Clinic Appointment Queue</h3>
        {loading ? (
          <div>
            <div className="skeleton skeleton-line" style={{ width: '100%' }} />
            <div className="skeleton skeleton-line" style={{ width: '80%' }} />
            <div className="skeleton skeleton-line" style={{ width: '60%' }} />
          </div>
        ) : appointments.length === 0 ? (
          <div className="empty-state" style={{ padding: '24px 16px' }}>
            <div className="empty-state-icon">
              <StethoscopeIcon size={24} />
            </div>
            <h4>No appointments yet</h4>
            <p>Appointments will appear here once pet owners book their visits.</p>
          </div>
        ) : (
          appointments.map((appt, idx) => {
            const visit = visitsByAppt[appt._id];
            return (
              <div
                key={appt._id}
                className="list-row"
                style={{
                  animation: `slideInRight var(--duration-slow) var(--ease-out) both`,
                  animationDelay: `${idx * 0.04}s`,
                }}
              >
                <div>
                  <strong>
                    {appt.petId?.name} ({appt.petId?.species})
                  </strong>{' '}
                  — {appt.reason}
                  <div className="muted">
                    Owner: {appt.ownerId?.name} &bull;{' '}
                    {appt.slotId?.startTime
                      ? new Date(appt.slotId.startTime).toLocaleString()
                      : 'N/A'}
                  </div>
                </div>
                <div className="row">
                  <span className="badge">{appt.status}</span>
                  {visit?.isApproved && (
                    <span className="badge" style={{ background: 'var(--success-bg)', color: 'var(--success)', borderColor: 'rgba(22,163,74,0.15)' }}>
                      Approved
                    </span>
                  )}
                  {appt.status === 'Booked' && !appt.confirmedByStaff && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => handleConfirmAppt(appt._id)}
                    >
                      Confirm
                    </button>
                  )}
                  {appt.status !== 'Cancelled' && (
                    <button type="button" onClick={() => openVisitEditor(appt)}>
                      {visit ? 'Edit / AI Summary' : 'Record Visit'}
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 2. Visit & AI Summary Editor */}
      {activeAppt && (
        <div className="card card-accent" ref={editorRef}>
          <div className="space-between" style={{ marginBottom: 14 }}>
            <h3 style={{ margin: 0 }}>
              Visit Editor: {activeAppt.petId?.name} ({activeAppt.reason})
            </h3>
            <button type="button" className="secondary" onClick={() => setActiveAppt(null)}>
              Close
            </button>
          </div>

          <form onSubmit={handleSaveVisit}>
            <label htmlFor="clinical-notes">Clinical Notes</label>
            <textarea
              id="clinical-notes"
              rows={3}
              placeholder="Enter examination findings, bullet points, home care instructions..."
              value={clinicalNotes}
              onChange={(e) => setClinicalNotes(e.target.value)}
              required
            />

            {!activeVisit && (
              <>
                <label>Medications (Optional)</label>
                <div className="row" style={{ marginBottom: 8 }}>
                  <input
                    style={{ flex: 1, marginBottom: 0 }}
                    placeholder="Medication name"
                    value={medName}
                    onChange={(e) => setMedName(e.target.value)}
                  />
                  <input
                    style={{ flex: 2, marginBottom: 0 }}
                    placeholder="Instructions (e.g., 1 tablet twice daily)"
                    value={medInstr}
                    onChange={(e) => setMedInstr(e.target.value)}
                  />
                  <button type="button" className="secondary" onClick={addMedication}>
                    + Add Med
                  </button>
                </div>
                {medications.length > 0 && (
                  <div style={{ padding: '10px 14px', background: 'var(--surface-subtle)', borderRadius: 'var(--radius-sm)', marginBottom: 14 }}>
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                      {medications.map((m, i) => (
                        <li key={i} style={{ marginBottom: 3, fontSize: '0.9rem' }}>
                          <strong>{m.name}</strong>
                          {m.instructions ? ` — ${m.instructions}` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <label>Preventive Care Plan (Auto-calculates next due date)</label>
                <div className="row" style={{ marginBottom: 8 }}>
                  <select
                    style={{ flex: 2, marginBottom: 0 }}
                    value={selectedCareId}
                    onChange={(e) => setSelectedCareId(e.target.value)}
                  >
                    {careItems.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name} (every {c.defaultIntervalDays} days)
                      </option>
                    ))}
                  </select>
                  <label className="row" style={{ marginBottom: 0, fontWeight: 500, gap: 4, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      style={{ width: 'auto', margin: 0 }}
                      checked={careConfirmed}
                      onChange={(e) => setCareConfirmed(e.target.checked)}
                    />
                    Vet Confirmed
                  </label>
                  <button type="button" className="secondary" onClick={addCareItem}>
                    + Care Item
                  </button>
                </div>
                {preventiveCare.length > 0 && (
                  <div style={{ padding: '10px 14px', background: 'var(--badge-bg)', borderRadius: 'var(--radius-sm)', marginBottom: 14 }}>
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                      {preventiveCare.map((c, i) => (
                        <li key={i} style={{ marginBottom: 3, fontSize: '0.9rem' }}>
                          <strong>{c.itemName}</strong> (every {c.intervalDays} days){' '}
                          <span className="badge" style={{ marginLeft: 4, fontSize: '0.7rem' }}>
                            {c.confirmedByVet ? 'Vet Confirmed' : 'Unconfirmed'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}

            {activeVisit && (
              <>
                <div className="summary-toolbar">
                  <button
                    type="button"
                    onClick={() => handleGenerateAI(activeVisit._id)}
                    disabled={generating}
                  >
                    {generating ? 'Generating...' : ownerSummary ? 'Regenerate AI Summary' : 'Generate AI Summary (Gemini)'}
                  </button>
                  {generationSource && <span className="badge">{generationSource}</span>}
                  {clinicalNotes !== savedClinicalNotes && (
                    <span className="badge amber">Unsaved clinical notes — Generate se pehle auto-save honge</span>
                  )}
                  {previousSummary && previousSummary !== ownerSummary && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => {
                        setOwnerSummary(previousSummary);
                        setPreviousSummary('');
                      }}
                    >
                      Undo regeneration
                    </button>
                  )}
                </div>

                <div className="summary-editor-grid">
                  <div>
                    <label htmlFor="owner-summary">
                      Owner-Facing Home Care Summary (Edit before approving)
                    </label>
                    <textarea
                      id="owner-summary"
                      rows={12}
                      value={ownerSummary}
                      onChange={(e) => setOwnerSummary(e.target.value)}
                      placeholder="Click 'Generate AI Summary' or write summary here..."
                    />
                    <div className="muted summary-char-count">{ownerSummary.trim().length} characters</div>
                  </div>
                  <SummaryPreview
                    petName={activeAppt.petId?.name}
                    reason={activeAppt.reason}
                    summary={ownerSummary}
                    medications={medications}
                    preventiveCare={preventiveCare}
                  />
                </div>
              </>
            )}

            <div className="row" style={{ marginTop: 4 }}>
              <button type="submit">{activeVisit ? 'Save Draft' : 'Save Visit Record'}</button>
              {activeVisit && !activeVisit.isApproved && (
                <button
                  type="button"
                  className="success-btn"
                  onClick={() => setShowApproveConfirm(true)}
                  disabled={ownerSummary.trim().length < 20 || approving}
                >
                  Approve &amp; Publish to Owner
                </button>
              )}
            </div>
          </form>
          {showApproveConfirm && activeVisit && (
            <div className="summary-confirm" role="alertdialog" aria-labelledby="approve-summary-title">
              <h4 id="approve-summary-title">Owner ko ye summary publish karein?</h4>
              <p className="muted">Publish ke baad ye summary owner ki pet timeline par nazar ayegi.</p>
              <SummaryPreview
                petName={activeAppt.petId?.name}
                reason={activeAppt.reason}
                summary={ownerSummary}
                medications={medications}
                preventiveCare={preventiveCare}
              />
              <div className="row" style={{ marginTop: 14 }}>
                <button type="button" className="success-btn" disabled={approving} onClick={() => handleApproveVisit(activeVisit._id)}>
                  {approving ? 'Publishing...' : 'Yes, Approve & Publish'}
                </button>
                <button type="button" className="secondary" disabled={approving} onClick={() => setShowApproveConfirm(false)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. Availability Slots */}
      <div className="card" style={{ animationDelay: '0.1s' }}>
        <h3>Create Availability Slot</h3>
        <form onSubmit={handleCreateSlot}>
          <div className="grid">
            <div>
              <label htmlFor="slot-start">Start Time</label>
              <input
                id="slot-start"
                type="datetime-local"
                value={slotStart}
                onChange={(e) => setSlotStart(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="slot-end">End Time</label>
              <input
                id="slot-end"
                type="datetime-local"
                value={slotEnd}
                onChange={(e) => setSlotEnd(e.target.value)}
                required
              />
            </div>
          </div>
          <button type="submit">Add Slot</button>
        </form>

        <h4 className="section-title" style={{ marginTop: 20 }}>
          <CalendarIcon size={16} /> All Slots
        </h4>
        {slots.length === 0 ? (
          <div className="muted" style={{ padding: '8px 0' }}>No slots created yet.</div>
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
              <span style={{ fontSize: '0.9rem' }}>
                <strong>{s.staffId?.name || 'Doctor'}</strong> &bull;{' '}
                {new Date(s.startTime).toLocaleString()} &rarr;{' '}
                {new Date(s.endTime).toLocaleTimeString()}
              </span>
              <div className="row">
                <span className="badge">{s.status}</span>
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
    </div>
  );
}
