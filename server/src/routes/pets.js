import { Router } from 'express';
import Pet from '../models/Pet.js';
import Appointment from '../models/Appointment.js';
import AvailabilitySlot from '../models/AvailabilitySlot.js';
import Reminder from '../models/Reminder.js';
import Visit from '../models/Visit.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { boundedNumber, cleanString, isValidObjectId, parseLimit } from '../middleware/validation.js';

const router = Router();
router.use(requireAuth);

function validateImage(value) {
  if (value === undefined || value === '') return '';
  if (typeof value !== 'string') return null;
  const image = value.trim();
  // The owner UI compresses uploads to a bounded JPEG data URL. External
  // image URLs must be HTTPS; HTTP, SVG, GIF, and oversized payloads are not
  // accepted.
  if (image.startsWith('data:image/jpeg;base64,')) {
    const encoded = image.slice('data:image/jpeg;base64,'.length);
    return image.length <= 200000 && /^[A-Za-z0-9+/=]+$/.test(encoded) ? image : null;
  }
  if (image.length > 2048) return null;
  try {
    const url = new URL(image);
    return url.protocol === 'https:' && !url.username && !url.password ? image : null;
  } catch {
    return null;
  }
}

function parsePetFields(body, { partial = false } = {}) {
  const fields = {};
  const stringRules = {
    name: [1, 80],
    species: [1, 40],
    breed: [0, 80],
    notes: [0, 2000],
  };
  for (const [field, [min, max]] of Object.entries(stringRules)) {
    if (body[field] === undefined) {
      if (!partial && min > 0) return null;
      continue;
    }
    if (typeof body[field] !== 'string') return null;
    const value = cleanString(body[field], max);
    if (value.length < min || body[field].trim().length > max) return null;
    fields[field] = value;
  }
  if (body.ageYears !== undefined) {
    const ageYears = boundedNumber(body.ageYears, { min: 0, max: 60 });
    if (ageYears === null) return null;
    fields.ageYears = ageYears;
  } else if (!partial) fields.ageYears = 0;

  if (body.weightKg !== undefined && body.weightKg !== null && body.weightKg !== '') {
    const weightKg = boundedNumber(body.weightKg, { min: 0.01, max: 500 });
    if (weightKg === null) return null;
    fields.weightKg = weightKg;
  }
  if (body.imageUrl !== undefined) {
    const imageUrl = validateImage(body.imageUrl);
    if (imageUrl === null) return null;
    fields.imageUrl = imageUrl;
  } else if (!partial) fields.imageUrl = '';

  return fields;
}

function canModifyPet(req, pet) {
  return req.user.role === 'admin' || (req.user.role === 'owner' && pet.ownerId.equals(req.user._id));
}

// Owners see their own pets; staff/admin have read-only clinic visibility.
router.get('/', async (req, res, next) => {
  try {
    const filter = req.user.role === 'owner' ? { ownerId: req.user._id } : {};
    if (req.user.role !== 'owner' && req.query.ownerId) {
      if (!isValidObjectId(req.query.ownerId)) return res.status(400).json({ error: 'Invalid ownerId' });
      filter.ownerId = req.query.ownerId;
    }
    const pets = await Pet.find(filter)
      .sort({ createdAt: -1 })
      .limit(parseLimit(req.query.limit, 100, 200));
    res.json({ pets });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRole('owner'), async (req, res, next) => {
  try {
    const fields = parsePetFields(req.body || {});
    if (!fields) return res.status(400).json({ error: 'Invalid pet profile fields' });
    const pet = await Pet.create({ ownerId: req.user._id, ...fields });
    res.status(201).json({ pet });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid pet id' });
    const pet = await Pet.findById(req.params.id);
    if (!pet) return res.status(404).json({ error: 'Pet not found' });
    if (req.user.role === 'owner' && !pet.ownerId.equals(req.user._id)) {
      return res.status(403).json({ error: 'Forbidden: not your pet' });
    }

    const visitFilter = { petId: pet._id };
    if (req.user.role === 'owner') visitFilter.isApproved = true;
    const [appointments, visits] = await Promise.all([
      Appointment.find({ petId: pet._id })
        .populate('slotId', 'startTime endTime status')
        .sort({ createdAt: -1 })
        .limit(100),
      Visit.find(visitFilter)
        .populate('staffId', 'name')
        .sort({ createdAt: -1 })
        .limit(100),
    ]);
    res.json({ pet, appointments, visits });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid pet id' });
    const pet = await Pet.findById(req.params.id);
    if (!pet) return res.status(404).json({ error: 'Pet not found' });
    if (!canModifyPet(req, pet)) {
      return res.status(403).json({ error: 'Forbidden: staff access to pet profiles is read-only' });
    }
    const fields = parsePetFields(req.body || {}, { partial: true });
    if (!fields || Object.keys(fields).length === 0) {
      return res.status(400).json({ error: 'Invalid pet profile fields' });
    }
    Object.assign(pet, fields);
    await pet.save();
    res.json({ pet });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid pet id' });
    const pet = await Pet.findById(req.params.id);
    if (!pet) return res.status(404).json({ error: 'Pet not found' });
    if (!canModifyPet(req, pet)) {
      return res.status(403).json({ error: 'Forbidden: staff access to pet profiles is read-only' });
    }

    const bookedAppts = await Appointment.find({ petId: pet._id, status: 'Booked' }).limit(100);
    if (bookedAppts.length > 0) {
      const slotIds = bookedAppts.map((a) => a.slotId);
      await AvailabilitySlot.updateMany({ _id: { $in: slotIds } }, { $set: { status: 'Available' } });
      await Appointment.updateMany({ petId: pet._id, status: 'Booked' }, { $set: { status: 'Cancelled' } });
    }
    await Reminder.deleteMany({ petId: pet._id });
    await pet.deleteOne();
    res.json({ message: 'Pet deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
