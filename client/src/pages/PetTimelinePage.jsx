import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../api.js';
import { CalendarIcon, CheckCircleIcon, StethoscopeIcon } from '../components/Icons.jsx';
import { SummaryContent } from '../components/SummaryContent.jsx';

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
          <div className="skeleton" style={{ width: 104, height: 104, borderRadius: 20 }} />
          <div style={{ flex: 1 }}>
            <div className="skeleton skeleton-line" style={{ width: '45%', height: 22 }} />
            <div className="skeleton skeleton-line" style={{ width: '30%' }} />
          </div>
        </div>
        <div className="skeleton skeleton-line" style={{ width: '100%' }} />
        <div className="skeleton skeleton-line" style={{ width: '80%' }} />
      </div>
    );
  }

  const { pet, appointments, visits } = data;
  const confirmedCareCount = visits.reduce(
    (sum, v) => sum + (v.preventiveCare?.filter((c) => c.confirmedByVet).length || 0),
    0
  );

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Link to="/owner" className="back-pill">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
          </svg>
          Back to My Pets
        </Link>
      </div>

      {/* Hero Pet Profile Header */}
      <section className="timeline-hero">
        <div className="space-between" style={{ gap: 20 }}>
          <div className="row" style={{ gap: 20, flex: 1, minWidth: 240 }}>
            {pet.imageUrl ? (
              <img src={pet.imageUrl} alt={pet.name} className="timeline-hero-avatar" />
            ) : (
              <div className="timeline-hero-fallback">{pet.name.charAt(0).toUpperCase()}</div>
            )}

            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="row" style={{ gap: 10, marginBottom: 4 }}>
                <h1 className="timeline-hero-title">{pet.name}</h1>
                <span
                  className="badge"
                  style={{
                    background: 'rgba(255,255,255,0.92)',
                    color: 'var(--pine-deep)',
                  }}
                >
                  {pet.species}
                </span>
              </div>

              <div className="timeline-hero-stats">
                <span className="timeline-hero-pill">Breed: {pet.breed || 'Mixed'}</span>
                <span className="timeline-hero-pill">Age: {pet.ageYears} yrs</span>
                {pet.weightKg && (
                  <span className="timeline-hero-pill">Weight: {pet.weightKg} kg</span>
                )}
              </div>
            </div>
          </div>

          <Link
            to="/owner/book"
            className="btn"
            style={{
              background: 'rgba(255, 255, 255, 0.95)',
              color: 'var(--pine-deep)',
              boxShadow: '0 8px 20px rgba(0, 0, 0, 0.16)',
            }}
          >
            <CalendarIcon size={16} /> Book New Visit
          </Link>
        </div>
      </section>

      {/* Summary KPIs */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Approved Visits</div>
          <div className="kpi-value">{visits.length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Appointments</div>
          <div className="kpi-value">{appointments.length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Preventive Care Items</div>
          <div className="kpi-value">{confirmedCareCount}</div>
        </div>
      </div>

      {/* Approved Visit Summaries Timeline */}
      <h2 className="section-title">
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
        <div className="timeline-track">
          {visits.map((visit, idx) => {
            const confirmedCare = visit.preventiveCare?.filter((c) => c.confirmedByVet) || [];
            return (
              <div key={visit._id} className="timeline-item">
                <span className="timeline-node" aria-hidden="true" />
                <div className="card" style={{ marginBottom: 0, animationDelay: `${idx * 0.06}s` }}>
                  <div className="space-between" style={{ marginBottom: 12, paddingBottom: 12, borderBottom: '1px solid var(--border-subtle)' }}>
                    <div>
                      <strong style={{ fontFamily: 'Outfit, sans-serif', fontSize: '1.02rem', color: 'var(--pine-deep)' }}>
                        Dr. {visit.staffId?.name || 'Clinic Vet'}
                      </strong>
                      <div className="muted" style={{ fontSize: '0.82rem', marginTop: 2 }}>
                        Visit recorded on {new Date(visit.createdAt).toLocaleDateString(undefined, {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </div>
                    </div>
                    <span className="badge">Vet Approved</span>
                  </div>

                  <SummaryContent text={visit.ownerSummary} />
                  <div className="row summary-owner-actions">
                    <Link to="/owner/book" className="btn secondary">Book follow-up</Link>
                    <button type="button" className="secondary" onClick={() => window.print()}>Print summary</button>
                  </div>

                  {(visit.medications?.length > 0 || confirmedCare.length > 0) && (
                    <div className="timeline-detail-grid">
                      {visit.medications?.length > 0 && (
                        <div className="detail-box-meds">
                          <strong style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.84rem', color: '#0369a1', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            Medications
                          </strong>
                          <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                            {visit.medications.map((m, i) => (
                              <li key={i} style={{ marginBottom: 4, fontSize: '0.9rem', color: 'var(--text)' }}>
                                <strong>{m.name}</strong>
                                {m.instructions ? <span className="muted"> — {m.instructions}</span> : ''}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {confirmedCare.length > 0 && (
                        <div className="detail-box-care">
                          <strong style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.84rem', color: 'var(--pine)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            Preventive Care Plan
                          </strong>
                          <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                            {confirmedCare.map((c) => (
                              <li key={c._id} style={{ marginBottom: 4, fontSize: '0.9rem', color: 'var(--text)' }}>
                                <strong>{c.itemName}</strong>
                                <span className="muted"> — Due {new Date(c.nextDueDate).toLocaleDateString()}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Appointments History */}
      <h2 className="section-title" style={{ marginTop: 32 }}>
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
          appointments.map((appt) => {
            const badgeClass =
              appt.status === 'Cancelled'
                ? 'badge danger'
                : appt.status === 'Completed'
                ? 'badge sky'
                : 'badge';
            return (
              <div key={appt._id} className="list-row">
                <div>
                  <strong style={{ fontFamily: 'Outfit, sans-serif', color: 'var(--pine-deep)' }}>
                    {appt.reason}
                  </strong>
                  <div className="muted">
                    {appt.slotId?.startTime
                      ? new Date(appt.slotId.startTime).toLocaleString()
                      : 'Scheduled slot'}
                    {appt.slotId?.staffId?.name ? ` • ${appt.slotId.staffId.name}` : ''}
                  </div>
                </div>
                <span className={badgeClass}>{appt.status}</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
