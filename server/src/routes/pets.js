import { Router } from 'express';
import Pet from '../models/Pet.js';
import Appointment from '../models/Appointment.js';
import Visit from '../models/Visit.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

// GET /api/pets — Owners only see their own pets; staff/admin can view all (or filter by ?ownerId=)
router.get('/', async (req, res, next) => {
  try {
    const filter = req.user.role === 'owner' ? { ownerId: req.user._id } : {};
    if (req.user.role !== 'owner' && req.query.ownerId) {
      filter.ownerId = req.query.ownerId;
    }

    const pets = await Pet.find(filter).sort({ createdAt: -1 });
    res.json({ pets });
  } catch (err) {
    next(err);
  }
});

// POST /api/pets — Create a pet profile for the logged-in owner
router.post('/', async (req, res, next) => {
  try {
    const { name, species, breed, ageYears, weightKg, notes, imageUrl } = req.body;
    if (!name || !species) {
      return res.status(400).json({ error: 'Pet name and species are required' });
    }

    const pet = await Pet.create({
      ownerId: req.user._id,
      name: name.trim(),
      species: species.trim(),
      breed: breed?.trim() || '',
      ageYears: ageYears ?? 0,
      weightKg,
      notes: notes?.trim() || '',
      imageUrl: imageUrl || '',
    });

    res.status(201).json({ pet });
  } catch (err) {
    next(err);
  }
});

// GET /api/pets/:id — Pet profile + health timeline (appointments + approved visits)
router.get('/:id', async (req, res, next) => {
  try {
    const pet = await Pet.findById(req.params.id);
    if (!pet) {
      return res.status(404).json({ error: 'Pet not found' });
    }
    if (req.user.role === 'owner' && !pet.ownerId.equals(req.user._id)) {
      return res.status(403).json({ error: 'Forbidden: not your pet' });
    }

    const visitFilter = { petId: pet._id };
    // Enforce clinical safety gate: owners only see approved visits
    if (req.user.role === 'owner') {
      visitFilter.isApproved = true;
    }

    const [appointments, visits] = await Promise.all([
      Appointment.find({ petId: pet._id })
        .populate('slotId', 'startTime endTime status')
        .sort({ createdAt: -1 }),
      Visit.find(visitFilter)
        .populate('staffId', 'name')
        .sort({ createdAt: -1 }),
    ]);

    res.json({ pet, appointments, visits });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/pets/:id — Update pet profile
router.patch('/:id', async (req, res, next) => {
  try {
    const pet = await Pet.findById(req.params.id);
    if (!pet) {
      return res.status(404).json({ error: 'Pet not found' });
    }
    if (req.user.role === 'owner' && !pet.ownerId.equals(req.user._id)) {
      return res.status(403).json({ error: 'Forbidden: not your pet' });
    }

    const allowed = ['name', 'species', 'breed', 'ageYears', 'weightKg', 'notes', 'imageUrl'];
    for (const field of allowed) {
      if (req.body[field] !== undefined) {
        pet[field] = req.body[field];
      }
    }

    await pet.save();
    res.json({ pet });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/pets/:id — Delete pet profile
router.delete('/:id', async (req, res, next) => {
  try {
    const pet = await Pet.findById(req.params.id);
    if (!pet) {
      return res.status(404).json({ error: 'Pet not found' });
    }
    if (req.user.role === 'owner' && !pet.ownerId.equals(req.user._id)) {
      return res.status(403).json({ error: 'Forbidden: not your pet' });
    }

    await pet.deleteOne();
    res.json({ message: 'Pet deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
