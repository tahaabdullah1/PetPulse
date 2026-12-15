import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api.js';
import { CalendarIcon, PawIcon } from '../components/Icons.jsx';

function resizeImageToDataUrl(file, maxSize = 400) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => reject(new Error('Could not read image file'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Failed to load file'));
    reader.readAsDataURL(file);
  });
}

function SkeletonCard() {
  return (
    <div className="card" style={{ padding: 20 }}>
      <div className="row" style={{ marginBottom: 16 }}>
        <div className="skeleton" style={{ width: 68, height: 68, borderRadius: 'var(--radius-md)' }} />
        <div style={{ flex: 1 }}>
          <div className="skeleton skeleton-line" style={{ width: '60%' }} />
          <div className="skeleton skeleton-line" style={{ width: '40%' }} />
        </div>
      </div>
      <div className="skeleton skeleton-line" style={{ width: '100%', height: 38 }} />
    </div>
  );
}

export function OwnerPetsPage() {
  const [pets, setPets] = useState([]);
  const [form, setForm] = useState({
    name: '',
    species: 'Dog',
    breed: '',
    ageYears: 1,
    weightKg: '',
    imageUrl: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [customSpecies, setCustomSpecies] = useState('');
  const [deletingId, setDeletingId] = useState('');
  const [success, setSuccess] = useState('');

  const loadPets = async () => {
    try {
      const data = await apiFetch('/api/pets');
      setPets(data.pets);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPets();
  }, []);

  const handleImageChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (JPG, PNG, WebP).');
      return;
    }
    try {
      const compressed = await resizeImageToDataUrl(file);
      setForm((prev) => ({ ...prev, imageUrl: compressed }));
      setError('');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    setError('');
    setAdding(true);
    try {
      await apiFetch('/api/pets', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          species: form.species === 'Other' ? customSpecies.trim() : form.species,
          ageYears: Number(form.ageYears) || 0,
          weightKg: form.weightKg ? Number(form.weightKg) : undefined,
        }),
      });
      setForm({ name: '', species: 'Dog', breed: '', ageYears: 1, weightKg: '', imageUrl: '' });
      setCustomSpecies('');
      setShowAddForm(false);
      setSuccess('Pet profile added.');
      loadPets();
    } catch (err) {
      setError(err.message);
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (pet) => {
    if (!window.confirm(`Delete ${pet.name}'s profile? Their timeline will no longer be available from My Pets.`)) return;
    setDeletingId(pet._id);
    try {
      await apiFetch(`/api/pets/${pet._id}`, { method: 'DELETE' });
      setPets((prev) => prev.filter((p) => p._id !== pet._id));
      setSuccess(`${pet.name}'s profile deleted.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId('');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Pets</h1>
          <p className="page-subtitle">Manage pet profiles and inspect vet-approved health timelines</p>
        </div>
        <div className="row">
          <button type="button" className="secondary" aria-expanded={showAddForm} onClick={() => setShowAddForm((v) => !v)}>
            {showAddForm ? 'Close Add Pet' : '+ Add Pet'}
          </button>
          <Link to="/owner/book" className="btn">
            <CalendarIcon size={16} /> Book Appointment
          </Link>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Registered Pets</div>
          <div className="kpi-value">{pets.length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Species</div>
          <div className="kpi-value">{new Set(pets.map((p) => p.species)).size}</div>
        </div>
      </div>

      {error && <div className="error" role="alert">{error}</div>}
      {success && <div className="success" role="status" aria-live="polite">{success}</div>}

      {loading ? (
        <div className="grid">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : pets.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <div className="empty-state-icon">
              <PawIcon size={24} />
            </div>
            <h4>No pets registered yet</h4>
            <p>Add your first furry friend and start tracking their health.</p>
            <button type="button" onClick={() => setShowAddForm(true)}>+ Add Your First Pet</button>
          </div>
        </div>
      ) : (
        <div className="grid">
          {pets.map((pet, idx) => (
            <div
              key={pet._id}
              className="card pet-card"
              style={{ animationDelay: `${idx * 0.06}s` }}
            >
              <div className="pet-banner">
                {pet.imageUrl ? (
                  <img src={pet.imageUrl} alt={pet.name} className="pet-banner-img" />
                ) : (
                  <div className="pet-banner-fallback">{pet.name.charAt(0).toUpperCase()}</div>
                )}
                <div className="pet-banner-overlay" aria-hidden="true" />
                <span className="pet-species-pill">{pet.species}</span>
              </div>

              <div className="pet-card-body">
                <h3 className="pet-card-name">{pet.name}</h3>

                <div className="pet-meta-grid">
                  <div className="pet-meta-box">
                    <div className="pet-meta-label">Breed</div>
                    <div className="pet-meta-value" title={pet.breed || 'Mixed'}>
                      {pet.breed || 'Mixed'}
                    </div>
                  </div>
                  <div className="pet-meta-box">
                    <div className="pet-meta-label">Age</div>
                    <div className="pet-meta-value">{pet.ageYears} yrs</div>
                  </div>
                  <div className="pet-meta-box">
                    <div className="pet-meta-label">Weight</div>
                    <div className="pet-meta-value">
                      {pet.weightKg ? `${pet.weightKg} kg` : '—'}
                    </div>
                  </div>
                </div>

                <div className="row" style={{ marginTop: 'auto' }}>
                  <Link to={`/owner/pets/${pet._id}`} className="btn" style={{ flex: 1 }}>
                    Health Timeline
                  </Link>
                  <button type="button" className="danger" disabled={deletingId === pet._id} onClick={() => handleDelete(pet)}>
                    {deletingId === pet._id ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showAddForm && (
      <div className="card">
        <h3>Register a New Pet</h3>
        <form onSubmit={handleAdd}>
          <div className="grid">
            <div>
              <label htmlFor="pet-name">Pet Name</label>
              <input
                id="pet-name"
                placeholder="e.g., Buddy"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div>
              <label htmlFor="pet-species">Species</label>
              <select
                id="pet-species"
                value={form.species}
                onChange={(e) => setForm({ ...form, species: e.target.value })}
                required
              >
                {['Dog', 'Cat', 'Bird', 'Rabbit', 'Fish', 'Other'].map((species) => (
                  <option key={species} value={species}>{species}</option>
                ))}
              </select>
              {form.species === 'Other' && (
                <input
                  aria-label="Custom species"
                  placeholder="Enter species"
                  value={customSpecies}
                  onChange={(e) => setCustomSpecies(e.target.value)}
                  required
                />
              )}
            </div>
            <div>
              <label htmlFor="pet-breed">Breed</label>
              <input
                id="pet-breed"
                placeholder="e.g., Golden Retriever"
                value={form.breed}
                onChange={(e) => setForm({ ...form, breed: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="pet-age">Age (years)</label>
              <input
                id="pet-age"
                type="number"
                min="0"
                step="0.5"
                value={form.ageYears}
                onChange={(e) => setForm({ ...form, ageYears: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="pet-weight">Weight (kg)</label>
              <input
                id="pet-weight"
                type="number"
                min="0"
                step="0.1"
                value={form.weightKg}
                onChange={(e) => setForm({ ...form, weightKg: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="pet-photo">Pet Photo (optional)</label>
              <input id="pet-photo" type="file" accept="image/*" onChange={handleImageChange} />
            </div>
          </div>

          {form.imageUrl && (
            <div className="row" style={{ marginBottom: 14, marginTop: 4 }}>
              <img src={form.imageUrl} alt="Pet preview" className="pet-photo" />
              <button
                type="button"
                className="secondary"
                onClick={() => setForm((prev) => ({ ...prev, imageUrl: '' }))}
              >
                Remove Photo
              </button>
            </div>
          )}

          <button type="submit" disabled={adding}>
            {adding ? 'Adding...' : 'Add Pet Profile'}
          </button>
        </form>
      </div>
      )}

    </div>
  );
}
