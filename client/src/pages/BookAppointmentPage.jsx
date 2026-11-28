import { useEffect, useState } from 'react';
import { apiFetch } from '../api.js';
import { CalendarIcon } from '../components/Icons.jsx';

export function BookAppointmentPage() {
  const [pets, setPets] = useState([]);
  const [slots, setSlots] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [petId, setPetId] = useState('');
  const [slotId, setSlotId] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [booking, setBooking] = useState(false);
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
      if (petsRes.pets.length > 0 && !petId) setPetId(petsRes.pets[0]._id);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleBook = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setBooking(true);
    try {
      await apiFetch('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({ petId, slotId, reason }),
      });
      setMessage('Appointment booked successfully!');
      setReason('');
      setSlotId('');
      loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setBooking(false);
    }
  };

  const handleCancel = async (id) => {
    setError('');
    setMessage('');
    try {
      await apiFetch(`/api/appointments/${id}/cancel`, { method: 'PATCH' });
      setMessage('Appointment cancelled and slot freed.');
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Book an Appointment</h1>
          <p className="page-subtitle">Reserve an available clinic slot for your pet</p>
        </div>
      </div>

      {error && <div className="error">{error}</div>}
      {message && <div className="success">{message}</div>}

      <div className="card">
        <h3>New Booking</h3>
        {loading ? (
          <div>
            <div className="skeleton skeleton-line" style={{ width: '100%', height: 42 }} />
            <div className="skeleton skeleton-line" style={{ width: '100%', height: 42, marginTop: 8 }} />
            <div className="skeleton skeleton-line" style={{ width: '50%', height: 42, marginTop: 8 }} />
          </div>
        ) : pets.length === 0 ? (
          <div className="empty-state" style={{ padding: '20px 16px' }}>
            <div className="empty-state-icon"><CalendarIcon size={22} /></div>
            <h4>Register a pet first</h4>
            <p>Add a pet on the My Pets page before booking an appointment.</p>
          </div>
        ) : slots.length === 0 ? (
          <div className="empty-state" style={{ padding: '20px 16px' }}>
            <div className="empty-state-icon"><CalendarIcon size={22} /></div>
            <h4>No open slots</h4>
            <p>No clinic slots are available right now. Check back soon!</p>
          </div>
        ) : (
          <form onSubmit={handleBook}>
            <div className="grid">
              <div>
                <label htmlFor="book-pet">Select Pet</label>
                <select id="book-pet" value={petId} onChange={(e) => setPetId(e.target.value)} required>
                  {pets.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name} ({p.species})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="book-slot">Available Time Slot</label>
                <select id="book-slot" value={slotId} onChange={(e) => setSlotId(e.target.value)} required>
                  <option value="">-- Choose a slot --</option>
                  {slots.map((s) => (
                    <option key={s._id} value={s._id}>
                      {new Date(s.startTime).toLocaleString()} — {s.staffId?.name || 'Vet'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label htmlFor="book-reason">Reason for Visit</label>
            <input
              id="book-reason"
              placeholder="e.g., Annual checkup, limping, vaccination"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />

            <button type="submit" disabled={booking || !slotId}>
              {booking ? 'Booking...' : 'Confirm Booking'}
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
          appointments.map((appt) => (
            <div key={appt._id} className="list-row">
              <div>
                <strong>
                  {appt.petId?.name} — {appt.reason}
                </strong>
                <div className="muted">
                  {appt.slotId?.startTime ? new Date(appt.slotId.startTime).toLocaleString() : ''}
                  {appt.confirmedByStaff ? ' • Confirmed by clinic' : ''}
                </div>
              </div>
              <div className="row">
                <span className={`badge ${appt.status === 'Cancelled' ? 'danger' : ''}`}>
                  {appt.status}
                </span>
                {appt.status === 'Booked' && (
                  <button type="button" className="danger" onClick={() => handleCancel(appt._id)}>
                    Cancel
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
