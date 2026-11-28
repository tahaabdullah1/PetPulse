import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../api.js';
import { CalendarIcon, CheckCircleIcon, StethoscopeIcon } from '../components/Icons.jsx';

function TimelineDot({ color = 'var(--teal-bright)' }) {
  return (
    <span
      style={{
        display: 'inline-block',
        width: 10,
        height: 10,
        borderRadius: '50%',
        background: color,
        boxShadow: `0 0 0 3px ${color}22`,
        flexShrink: 0,
      }}
      aria-hidden="true"
    />
  );
}

export function PetTimelinePage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch(`/api/pets/${id}`)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [id]);

  if (error) return <div className="error">{error}</div>;
  if (!data) {
    return (
      <div className="card" style={{ padding: 32 }}>
        <div className="row" style={{ marginBottom: 16 }}>
          <div className="skeleton" style={{ width: 92, height: 92, borderRadius: 'var(--radius-lg)' }} />
          <div style={{ flex: 1 }}>
            <div className="skeleton skeleton-line" style={{ width: '50%' }} />
            <div className="skeleton skeleton-line" style={{ width: '35%' }} />
          </div>
        </div>
        <div className="skeleton skeleton-line" style={{ width: '100%' }} />
        <div className="skeleton skeleton-line" style={{ width: '80%' }} />
      </div>
    );
  }

  const { pet, appointments, visits } = data;

  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <Link to="/owner" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.9rem' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
          Back to My Pets
        </Link>
      </div>

      {/* Pet Profile Card */}
      <div className="card" style={{ animationDelay: '0.05s' }}>
        <div className="row" style={{ gap: 16 }}>
          {pet.imageUrl ? (
            <img src={pet.imageUrl} alt={pet.name} className="pet-photo-lg" />
          ) : (
            <div className="pet-avatar-fallback" style={{ width: 92, height: 92, fontSize: '2rem', borderRadius: 'var(--radius-lg)' }}>
              {pet.name.charAt(0).toUpperCase()}
            </div>
          )}
          <div style={{ flex: 1 }}>
            <div className="space-between">
              <h1 className="page-title" style={{ margin: 0 }}>{pet.name}</h1>
              <span className="badge">{pet.species}</span>
            </div>
            <div className="muted" style={{ marginBottom: 0, marginTop: 8 }}>
              <span className="stat-pill" style={{ marginRight: 6 }}>Breed: {pet.breed || 'N/A'}</span>
              <span className="stat-pill" style={{ marginRight: 6 }}>Age: {pet.ageYears} yrs</span>
              {pet.weightKg && <span className="stat-pill">Weight: {pet.weightKg} kg</span>}
            </div>
          </div>
        </div>
      </div>

      {/* Approved Visit Summaries */}
      <h2 className="section-title" style={{ marginTop: 28 }}>
        <StethoscopeIcon size={18} /> Approved Visit Summaries
      </h2>

      {visits.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <div className="empty-state-icon">
              <CheckCircleIcon size={24} />
            </div>
            <h4>No approved visit summaries yet</h4>
            <p>Visit summaries will appear here once your vet records and approves them.</p>
          </div>
        </div>
      ) : (
        visits.map((visit, idx) => (
          <div key={visit._id} className="card" style={{ animationDelay: `${idx * 0.06}s` }}>
            <div className="space-between" style={{ marginBottom: 10 }}>
              <div className="row" style={{ gap: 8 }}>
                <TimelineDot />
                <strong>Vet: {visit.staffId?.name || 'Clinic Vet'}</strong>
              </div>
              <span className="badge">{new Date(visit.createdAt).toLocaleDateString()}</span>
            </div>

            <p style={{ whiteSpace: 'pre-line', marginTop: 0, lineHeight: 1.65, color: 'var(--text-secondary)' }}>
              {visit.ownerSummary || visit.clinicalNotes}
            </p>

            {visit.medications?.length > 0 && (
              <div style={{ marginTop: 14, padding: '12px 14px', background: 'var(--surface-subtle)', borderRadius: 'var(--radius-sm)' }}>
                <strong style={{ fontSize: '0.85rem', color: 'var(--pine)' }}>Medications</strong>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                  {visit.medications.map((m, i) => (
                    <li key={i} style={{ marginBottom: 3, fontSize: '0.9rem' }}>
                      {m.name}
                      {m.instructions ? <span className="muted"> — {m.instructions}</span> : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {visit.preventiveCare?.filter((c) => c.confirmedByVet).length > 0 && (
              <div style={{ marginTop: 10, padding: '12px 14px', background: 'var(--badge-bg)', borderRadius: 'var(--radius-sm)' }}>
                <strong style={{ fontSize: '0.85rem', color: 'var(--badge-text)' }}>Confirmed Preventive Care</strong>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                  {visit.preventiveCare
                    .filter((c) => c.confirmedByVet)
                    .map((c) => (
                      <li key={c._id} style={{ marginBottom: 3, fontSize: '0.9rem' }}>
                        {c.itemName} — Due {new Date(c.nextDueDate).toLocaleDateString()}
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </div>
        ))
      )}

      {/* Appointments */}
      <h2 className="section-title">
        <CalendarIcon size={18} /> Appointments
      </h2>

      <div className="card">
        {appointments.length === 0 ? (
          <div className="empty-state" style={{ padding: '28px 20px' }}>
            <div className="empty-state-icon">
              <CalendarIcon size={24} />
            </div>
            <h4>No appointments yet</h4>
            <p>Book your first appointment to see it listed here.</p>
          </div>
        ) : (
          appointments.map((appt) => (
            <div key={appt._id} className="list-row">
              <div>
                <strong>{appt.reason}</strong>
                <div className="muted">
                  {appt.slotId?.startTime
                    ? new Date(appt.slotId.startTime).toLocaleString()
                    : 'Scheduled slot'}
                </div>
              </div>
              <span className={`badge ${appt.status === 'Cancelled' ? 'danger' : ''}`}>
                {appt.status}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
