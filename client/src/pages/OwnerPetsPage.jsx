import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api.js';
import { CalendarIcon } from '../components/Icons.jsx';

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
    try {
      await apiFetch('/api/pets', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          ageYears: Number(form.ageYears) || 0,
          weightKg: form.weightKg ? Number(form.weightKg) : undefined,
        }),
      });
      setForm({ name: '', species: 'Dog', breed: '', ageYears: 1, weightKg: '', imageUrl: '' });
      loadPets();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this pet profile?')) return;
    try {
      await apiFetch(`/api/pets/${id}`, { method: 'DELETE' });
      setPets((prev) => prev.filter((p) => p._id !== id));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Pets</h1>
          <p className="page-subtitle">Manage pet profiles and inspect vet-approved health timelines</p>
        </div>
        <Link to="/owner/book" className="btn">
          <CalendarIcon size={17} /> Book Appointment
        </Link>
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

      {error && <div className="error">{error}</div>}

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
              <input
                id="pet-species"
                placeholder="Dog, Cat, Bird..."
                value={form.species}
                onChange={(e) => setForm({ ...form, species: e.target.value })}
                required
              />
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
            <div className="row" style={{ marginBottom: 14 }}>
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

          <button type="submit">Add Pet Profile</button>
        </form>
      </div>

      {loading ? (
        <p className="muted">Loading pets...</p>
      ) : pets.length === 0 ? (
        <div className="card muted">No pets yet. Register your first pet above!</div>
      ) : (
        <div className="grid">
          {pets.map((pet) => (
            <div key={pet._id} className="card pet-card">
              <div className="row" style={{ marginBottom: 16 }}>
                {pet.imageUrl ? (
                  <img src={pet.imageUrl} alt={pet.name} className="pet-photo" />
                ) : (
                  <div className="pet-avatar-fallback">{pet.name.charAt(0).toUpperCase()}</div>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="space-between">
                    <h3 style={{ margin: 0 }}>{pet.name}</h3>
                    <span className="badge">{pet.species}</span>
                  </div>
                  <div className="muted" style={{ marginTop: 4 }}>
                    {pet.breed || 'Mixed'} • {pet.ageYears} yrs
                    {pet.weightKg ? ` • ${pet.weightKg} kg` : ''}
                  </div>
                </div>
              </div>

              <div className="row">
                <Link to={`/owner/pets/${pet._id}`} className="btn" style={{ flex: 1 }}>
                  Health Timeline
                </Link>
                <button type="button" className="danger" onClick={() => handleDelete(pet._id)}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
