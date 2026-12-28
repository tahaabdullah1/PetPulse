import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../api.js';
import { CalendarIcon } from '../components/Icons.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const REASON_CHIPS = ['Annual checkup', 'Vaccination', 'Limping', 'Not eating', 'Vomiting', 'Follow-up visit'];

export function BookAppointmentPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [pets, setPets] = useState([]);
  const [slots, setSlots] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [petId, setPetId] = useState(searchParams.get('petId') || '');
  const [slotId, setSlotId] = useState('');
  const [reason, setReason] = useState(searchParams.get('reason') || '');
  const [message, setMessage] = useState('');
  const [confirmation, setConfirmation] = useState(null);
  const [error, setError] = useState('');
  const [booking, setBooking] = useState(false);
  const [cancellingId, setCancellingId] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    try {
      const [petsRes, slotsRes, apptsRes] = await Promise.all([
        apiFetch('/api/pets'),
        apiFetch('/api/slots'),
        apiFetch('/api/appointments'),
      ]);
      setPets(petsRes.pets);
      setSlots(slotsRes.slots);
      setAppointments(apptsRes.appointments);
      setPetId((current) =>
        petsRes.pets.some((pet) => pet._id === current) ? current : petsRes.pets[0]?._id || ''
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadAll(); }, []);

  const groupedSlots = useMemo(() => {
    const groups = new Map();
    [...slots]
      .sort((a, b) => new Date(a.startTime) - new Date(b.startTime))
      .forEach((slot) => {
        const key = new Date(slot.startTime).toLocaleDateString(undefined, {
          weekday: 'long', month: 'short', day: 'numeric', year: 'numeric',
        });
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(slot);
      });
    return [...groups.entries()];
  }, [slots]);

  const { upcoming, past } = useMemo(() => {
    const now = Date.now();
    const sorted = [...appointments].sort(
      (a, b) => new Date(a.slotId?.startTime || 0) - new Date(b.slotId?.startTime || 0)
    );
    return {
      upcoming: sorted.filter((a) => a.status === 'Booked' && new Date(a.slotId?.startTime || 0).getTime() >= now),
      past: sorted.filter((a) => !(a.status === 'Booked' && new Date(a.slotId?.startTime || 0).getTime() >= now)).reverse(),
    };
  }, [appointments]);

  const handleBook = async (e) => {
    e.preventDefault();
    setError(''); setMessage(''); setConfirmation(null); setBooking(true);
    const pet = pets.find((p) => p._id === petId);
    const slot = slots.find((s) => s._id === slotId);
    try {
      const data = await apiFetch('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({ petId, slotId, reason: reason.trim() }),
      });
      setConfirmation({ pet, slot, reason: reason.trim(), channels: data.confirmation });
      setMessage('Appointment booked successfully!');
      setReason(''); setSlotId('');
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setBooking(false);
    }
  };

  const handleCancel = async (appt) => {
    if (!window.confirm(`Cancel ${appt.petId?.name || 'this pet'}'s appointment for “${appt.reason}”? The slot will become available again.`)) return;
    setError(''); setMessage(''); setCancellingId(appt._id);
    try {
      await apiFetch(`/api/appointments/${appt._id}/cancel`, { method: 'PATCH' });
      setMessage('Appointment cancelled and slot freed.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setCancellingId('');
    }
  };

  const renderAppointment = (appt) => (
    <div key={appt._id} className="list-row">
      <div>
        <strong>{appt.petId?.name} — {appt.reason}</strong>
        <div className="muted">
          {appt.slotId?.startTime ? new Date(appt.slotId.startTime).toLocaleString() : 'Time unavailable'}
          {appt.slotId?.staffId?.name ? ` • ${appt.slotId.staffId.name}` : ''}
          {appt.confirmedByStaff ? ' • Confirmed by clinic' : appt.status === 'Booked' ? ' • Awaiting clinic confirmation' : ''}
        </div>
      </div>
      <div className="row">
        <span className={`badge ${appt.status === 'Cancelled' ? 'danger' : ''}`}>{appt.status}</span>
        {appt.status === 'Booked' && (
          <button type="button" className="danger" disabled={cancellingId === appt._id} onClick={() => handleCancel(appt)}>
            {cancellingId === appt._id ? 'Cancelling...' : 'Cancel'}
          </button>
        )}
      </div>
    </div>
  );

  const renderAvailableSlots = (readOnly = false) => (
    <fieldset className="slot-fieldset">
      <legend>Available Time Slot{readOnly ? 's' : ''}</legend>
      {groupedSlots.map(([date, dateSlots]) => (
        <div key={date} className="slot-date-group">
          <h4>{date}</h4>
          <div className="slot-grid">
            {dateSlots.map((slot) => {
              const start = new Date(slot.startTime);
              const end = slot.endTime ? new Date(slot.endTime) : null;
              const selected = !readOnly && slotId === slot._id;
              return (
                <button
                  key={slot._id}
                  type="button"
                  className={`slot-card ${selected ? 'selected' : ''}`}
                  aria-pressed={readOnly ? undefined : selected}
                  disabled={readOnly}
                  onClick={readOnly ? undefined : () => setSlotId(slot._id)}
                >
                  <strong>{start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</strong>
                  <span>{end ? `to ${end.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Clinic slot'}</span>
                  <span>{slot.staffId?.name || 'Vet'}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </fieldset>
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Book an Appointment</h1>
          <p className="page-subtitle">Reserve an available clinic slot for your pet</p>
        </div>
      </div>

      {error && <div className="error" role="alert">{error}</div>}
      {message && <div className="success" role="status" aria-live="polite">{message}</div>}
      {confirmation && (
        <div className="booking-confirmation" role="status">
          <strong>Booking confirmed for {confirmation.pet?.name}</strong>
          <div>{confirmation.slot ? new Date(confirmation.slot.startTime).toLocaleString() : ''}{confirmation.slot?.staffId?.name ? ` with ${confirmation.slot.staffId.name}` : ''}</div>
          <div className="muted">Reason: {confirmation.reason}. The clinic may still confirm the appointment from the staff queue.</div>
          {confirmation.channels?.enabled && (
            <div className="muted">
              Confirmation sent to your email{confirmation.channels.whatsapp ? ' and WhatsApp number' : ''}.
              {!confirmation.channels.whatsapp && (
                <> Add your WhatsApp number in <Link to="/owner/profile">My Profile</Link> to receive it there too.</>
              )}
            </div>
          )}
        </div>
      )}

      {!user?.phone && (
        <div className="card" role="status">
          <strong>Add your WhatsApp number</strong>
          <div className="muted">
            Booking confirmations aur reminders ke liye WhatsApp number lazmi hai. Pehle My Profile mein number add karein, phir appointment book karein.
          </div>
          <Link to="/owner/profile" className="btn" style={{ marginTop: 10 }}>Add WhatsApp Number</Link>
        </div>
      )}

      <div className="card">
        <h3>New Booking</h3>
        {loading ? (
          <div aria-label="Loading booking options">
            <div className="skeleton skeleton-line" style={{ width: '100%', height: 42 }} />
            <div className="skeleton skeleton-line" style={{ width: '100%', height: 42, marginTop: 8 }} />
          </div>
        ) : pets.length === 0 ? (
          <>
            <div className="empty-state" style={{ padding: '20px 16px' }}>
              <div className="empty-state-icon"><CalendarIcon size={22} /></div>
              <h4>Register a pet first</h4>
              <p>Add a pet before booking an appointment. Available clinic slots are shown below.</p>
              <Link to="/owner" className="btn">Go to My Pets</Link>
            </div>
            {slots.length > 0 ? renderAvailableSlots(true) : (
              <p className="muted">No clinic slots are available right now.</p>
            )}
          </>
        ) : slots.length === 0 ? (
          <div className="empty-state" style={{ padding: '20px 16px' }}>
            <div className="empty-state-icon"><CalendarIcon size={22} /></div>
            <h4>No open slots</h4>
            <p>No clinic slots are available right now. Check reminders or symptom guidance meanwhile.</p>
            <div className="row" style={{ justifyContent: 'center' }}>
              <Link to="/owner/reminders" className="btn secondary">View Reminders</Link>
              <Link to="/owner/symptoms" className="btn">Symptom Check</Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleBook}>
            <label htmlFor="book-pet">Select Pet</label>
            <select id="book-pet" value={petId} onChange={(e) => setPetId(e.target.value)} required>
              {pets.map((p) => <option key={p._id} value={p._id}>{p.name} ({p.species})</option>)}
            </select>

            {renderAvailableSlots()}

            <label>Common Reasons</label>
            <div className="filter-pills">
              {REASON_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className={`filter-pill ${reason === chip ? 'active' : ''}`}
                  aria-pressed={reason === chip}
                  onClick={() => setReason(reason === chip ? '' : chip)}
                >
                  {chip}
                </button>
              ))}
            </div>
            <label htmlFor="book-reason">Reason for Visit</label>
            <textarea
              id="book-reason"
              rows={3}
              placeholder="e.g., Annual checkup, limping since yesterday, vaccination due"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
            <button type="submit" disabled={booking || !slotId || !reason.trim() || !user?.phone}>
              {booking ? 'Booking...' : !user?.phone ? 'Add WhatsApp Number First' : slotId ? 'Confirm Booking' : 'Select a Slot to Continue'}
            </button>
          </form>
        )}
      </div>

      <div className="card" style={{ animationDelay: '0.08s' }}>
        <h3>My Appointments</h3>
        {appointments.length === 0 ? (
          <div className="empty-state" style={{ padding: '20px 16px' }}>
            <div className="empty-state-icon"><CalendarIcon size={22} /></div>
            <h4>No appointments booked yet</h4>
            <p>Your booked appointments will appear here once you reserve a slot.</p>
          </div>
        ) : (
          <>
            <h4 className="section-title">Upcoming</h4>
            {upcoming.length ? upcoming.map(renderAppointment) : <p className="muted">No upcoming appointments.</p>}
            {past.length > 0 && <><h4 className="section-title" style={{ marginTop: 22 }}>Past &amp; Cancelled</h4>{past.map(renderAppointment)}</>}
          </>
        )}
      </div>
    </div>
  );
}
