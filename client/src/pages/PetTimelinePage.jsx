import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../api.js';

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
  if (!data) return <div className="muted">Loading health timeline...</div>;

  const { pet, appointments, visits } = data;

  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <Link to="/owner">&larr; Back to My Pets</Link>
      </div>

      <div className="card">
        <div className="row">
          {pet.imageUrl ? (
            <img src={pet.imageUrl} alt={pet.name} className="pet-photo-lg" />
          ) : (
            <div className="pet-avatar-fallback" style={{ width: 92, height: 92, fontSize: '2rem' }}>
              {pet.name.charAt(0).toUpperCase()}
            </div>
          )}
          <div style={{ flex: 1 }}>
            <div className="space-between">
              <h1 className="page-title" style={{ margin: 0 }}>{pet.name}</h1>
              <span className="badge">{pet.species}</span>
            </div>
            <p className="muted" style={{ marginBottom: 0, marginTop: 6 }}>
              Breed: {pet.breed || 'N/A'} • Age: {pet.ageYears} yrs
              {pet.weightKg ? ` • Weight: ${pet.weightKg} kg` : ''}
            </p>
          </div>
        </div>
      </div>

      <h2 style={{ marginTop: 24, marginBottom: 12 }}>Approved Visit Summaries</h2>
      {visits.length === 0 ? (
        <div className="card muted">No approved visit summaries yet.</div>
      ) : (
        visits.map((visit) => (
          <div key={visit._id} className="card">
            <div className="space-between" style={{ marginBottom: 10 }}>
              <strong>Vet: {visit.staffId?.name || 'Clinic Vet'}</strong>
              <span className="badge">{new Date(visit.createdAt).toLocaleDateString()}</span>
            </div>

            <p style={{ whiteSpace: 'pre-line', marginTop: 0 }}>
              {visit.ownerSummary || visit.clinicalNotes}
            </p>

            {visit.medications?.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <strong>Medications</strong>
                <ul>
                  {visit.medications.map((m, idx) => (
                    <li key={idx}>
                      {m.name}
                      {m.instructions ? ` — ${m.instructions}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {visit.preventiveCare?.filter((c) => c.confirmedByVet).length > 0 && (
              <div style={{ marginTop: 12 }}>
                <strong>Confirmed Preventive Care</strong>
                <ul>
                  {visit.preventiveCare
                    .filter((c) => c.confirmedByVet)
                    .map((c) => (
                      <li key={c._id}>
                        {c.itemName} — Due {new Date(c.nextDueDate).toLocaleDateString()}
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </div>
        ))
      )}

      <h2 style={{ marginTop: 24, marginBottom: 12 }}>Appointments</h2>
      <div className="card">
        {appointments.length === 0 ? (
          <div className="muted">No appointments yet.</div>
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
