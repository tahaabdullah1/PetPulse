import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api.js';
import { AlertTriangleIcon, CalendarIcon, CheckCircleIcon } from '../components/Icons.jsx';

const QUICK_SYMPTOMS = [
  'Vomiting',
  'Lethargy',
  'Not eating',
  'Limping',
  'Coughing',
  'Diarrhea',
  'Difficulty breathing',
];

export function SymptomGuidancePage() {
  const [pets, setPets] = useState([]);
  const [selectedPetId, setSelectedPetId] = useState('');
  const [species, setSpecies] = useState('Dog');
  const [ageYears, setAgeYears] = useState('2');
  const [symptoms, setSymptoms] = useState('');
  const [guidance, setGuidance] = useState(null);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [selectedSigns, setSelectedSigns] = useState([]);
  const resultRef = useRef(null);

  useEffect(() => {
    apiFetch('/api/pets')
      .then((res) => {
        setPets(res.pets || []);
        if (res.pets?.length > 0) {
          const first = res.pets[0];
          setSelectedPetId(first._id);
          setSpecies(first.species || 'Dog');
          setAgeYears(String(first.ageYears ?? 1));
        }
      })
      .catch(() => {});
  }, []);

  const handlePetSelect = (id) => {
    setSelectedPetId(id);
    const pet = pets.find((p) => p._id === id);
    if (pet) {
      setSpecies(pet.species || 'Dog');
      setAgeYears(String(pet.ageYears ?? 1));
    }
  };

  const toggleSymptom = (label) => {
    const selected = selectedSigns.includes(label);
    setSelectedSigns((prev) => selected ? prev.filter((item) => item !== label) : [...prev, label]);
    setSymptoms((prev) => {
      if (selected) {
        return prev
          .replace(new RegExp(`(^|,\\s*)${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'), '')
          .replace(/^,\s*/, '')
          .trim();
      }
      if (prev.toLowerCase().includes(label.toLowerCase())) return prev;
      return prev.trim() ? `${prev.trim()}, ${label.toLowerCase()}` : label;
    });
  };

  const handleCheck = async (e) => {
    e.preventDefault();
    setError('');
    setChecking(true);
    try {
      const res = await apiFetch('/api/guidance/check', {
        method: 'POST',
        body: JSON.stringify({ species, ageYears, symptoms }),
      });
      setGuidance(res.guidance);
      requestAnimationFrame(() => {
        resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        resultRef.current?.focus({ preventScroll: true });
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setChecking(false);
    }
  };

  const urgencyBadge =
    guidance?.urgency === 'Emergency'
      ? 'badge danger'
      : guidance?.urgency === 'Urgent'
      ? 'badge amber'
      : 'badge';

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Symptom Guidance</h1>
          <p className="page-subtitle">
            Check urgency &amp; red-flag warning signs before booking your clinic visit
          </p>
        </div>
        <Link to="/owner/book" className="btn">
          <CalendarIcon size={16} /> Book Appointment
        </Link>
      </div>

      {error && <div className="error" role="alert">{error}</div>}

      <div className="card">
        <h3>Describe Your Pet&apos;s Symptoms</h3>
        <form onSubmit={handleCheck}>
          <div className="grid">
            {pets.length > 0 && (
              <div>
                <label htmlFor="guide-pet">Select Registered Pet (optional)</label>
                <select
                  id="guide-pet"
                  value={selectedPetId}
                  onChange={(e) => handlePetSelect(e.target.value)}
                >
                  {pets.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name} ({p.species})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="guide-species">Species</label>
              <input
                id="guide-species"
                placeholder="Dog, Cat, Bird..."
                value={species}
                onChange={(e) => setSpecies(e.target.value)}
                required
              />
            </div>

            <div>
              <label htmlFor="guide-age">Age (years)</label>
              <input
                id="guide-age"
                type="number"
                min="0"
                step="0.5"
                value={ageYears}
                onChange={(e) => setAgeYears(e.target.value)}
              />
            </div>
          </div>

          <label style={{ marginBottom: 8 }}>Quick Add Common Signs</label>
          <div className="filter-pills">
            {QUICK_SYMPTOMS.map((item) => (
              <button
                key={item}
                type="button"
                className={`filter-pill ${selectedSigns.includes(item) ? 'active' : ''}`}
                aria-pressed={selectedSigns.includes(item)}
                onClick={() => toggleSymptom(item)}
              >
                {selectedSigns.includes(item) ? '✓ ' : '+ '}{item}
              </button>
            ))}
          </div>

          <label htmlFor="guide-symptoms">Observed Symptoms &amp; Duration</label>
          <textarea
            id="guide-symptoms"
            rows={4}
            placeholder="e.g., Vomiting twice since morning, low energy, drinking less water..."
            value={symptoms}
            onChange={(e) => setSymptoms(e.target.value)}
            required
          />

          <button type="submit" disabled={checking}>
            {checking ? (
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="btn-spinner" />
                Checking Symptoms...
              </span>
            ) : (
              'Check Urgency & Guidance'
            )}
          </button>
        </form>
      </div>

      {guidance && (
        <div className={`card card-accent guidance-result guidance-${guidance.urgency?.toLowerCase()}`} ref={resultRef} tabIndex={-1} role="status" aria-live="polite">
          <div className="space-between" style={{ marginBottom: 14 }}>
            <div className="row" style={{ gap: 10 }}>
              <AlertTriangleIcon size={20} />
              <h3 style={{ margin: 0 }}>Triage Assessment</h3>
            </div>
            <span className={urgencyBadge} style={{ fontSize: '0.82rem', padding: '5px 14px' }}>
              {guidance.urgency} Care
            </span>
          </div>

          {(guidance.urgency === 'Emergency' || guidance.urgency === 'Urgent') && (
            <div className={`guidance-banner ${guidance.urgency.toLowerCase()}`} role="alert">
              <AlertTriangleIcon size={18} />
              <span>{guidance.urgency === 'Emergency'
                ? 'Emergency signs ho sakte hain — clinic ko foran call karein ya nearest emergency vet ke paas jayein.'
                : 'Urgent care recommended hai — aaj hi clinic visit book karein aur symptoms monitor karein.'}</span>
            </div>
          )}
          <p className="guidance-safety-note">Ye guidance diagnosis nahi hai. Agar halat bigray to online result ka intezar na karein.</p>
          <p style={{ marginTop: 0, lineHeight: 1.65, color: 'var(--text)' }}>
            {guidance.summary}
          </p>

          <div className="timeline-detail-grid">
            <div className="detail-box-meds" style={{ background: '#fef2f2', borderColor: '#fecaca' }}>
              <strong
                style={{
                  fontFamily: 'Outfit, sans-serif',
                  fontSize: '0.84rem',
                  color: '#b91c1c',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                Red Flags to Watch
              </strong>
              <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                {guidance.redFlags?.map((flag, i) => (
                  <li key={i} style={{ marginBottom: 4, fontSize: '0.9rem' }}>
                    {flag}
                  </li>
                ))}
              </ul>
            </div>

            <div className="detail-box-care">
              <strong
                style={{
                  fontFamily: 'Outfit, sans-serif',
                  fontSize: '0.84rem',
                  color: 'var(--pine)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                Recommended Next Steps
              </strong>
              <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                {guidance.nextSteps?.map((step, i) => (
                  <li key={i} style={{ marginBottom: 4, fontSize: '0.9rem' }}>
                    {step}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div
            className="row"
            style={{
              marginTop: 18,
              paddingTop: 14,
              borderTop: '1px solid var(--border-subtle)',
              justifyContent: 'space-between',
            }}
          >
            <span className="muted" style={{ fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: 6 }}>
              <CheckCircleIcon size={15} /> {guidance.disclaimer}
            </span>
<Link to={`/owner/book?${new URLSearchParams({ ...(selectedPetId ? { petId: selectedPetId } : {}), reason: `Symptom check (${guidance.urgency}): ${symptoms}` }).toString()}`} className="btn">
              <CalendarIcon size={16} /> Book with These Symptoms
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
