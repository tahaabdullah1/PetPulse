import { Router } from 'express';
import Appointment from '../models/Appointment.js';
import AvailabilitySlot from '../models/AvailabilitySlot.js';
import CarePlanItem from '../models/CarePlanItem.js';
import Visit from '../models/Visit.js';
import Pet from '../models/Pet.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { generateVisitSummary } from '../services/aiService.js';
import { summaryLimiter } from '../middleware/security.js';
import { boundedNumber, cleanString, isPlainObject, isValidObjectId, parseLimit } from '../middleware/validation.js';

const router = Router();

router.use(requireAuth);

function parseMedications(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 20) return null;
  const medications = [];
  for (const entry of value) {
    if (!isPlainObject(entry)) return null;
    const name = cleanString(entry.name, 120);
    const instructions = cleanString(entry.instructions, 1000);
    if (!name || (entry.instructions !== undefined && typeof entry.instructions !== 'string')) return null;
    medications.push({ name, instructions });
  }
  return medications;
}

function parseSummary(value) {
  if (typeof value !== 'string') return null;
  const summary = value.trim();
  return summary.length >= 20 && summary.length <= 8000 ? summary : null;
}

// GET /api/visits?appointmentId=... or ?petId=...
router.get('/', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.appointmentId) {
      if (!isValidObjectId(req.query.appointmentId)) return res.status(400).json({ error: 'Invalid appointmentId' });
      filter.appointmentId = req.query.appointmentId;
    }
    if (req.query.petId) {
      if (!isValidObjectId(req.query.petId)) return res.status(400).json({ error: 'Invalid petId' });
      filter.petId = req.query.petId;
    }

    if (req.user.role === 'staff') {
      filter.staffId = req.user._id;
    }

    if (req.user.role === 'owner') {
      // Owners can only view approved visits for their own pets
      const myPets = await Pet.find({ ownerId: req.user._id }).select('_id');
      const myPetIds = myPets.map((p) => p._id);
      filter.petId = req.query.petId
        ? myPetIds.some((id) => id.equals(req.query.petId))
          ? req.query.petId
          : null
        : { $in: myPetIds };
      filter.isApproved = true;
    }

    const visits = await Visit.find(filter)
      .populate('petId', 'name species')
      .populate('staffId', 'name')
      .sort({ createdAt: -1 })
      .limit(parseLimit(req.query.limit, 100, 200));

    res.json({ visits });
  } catch (err) {
    next(err);
  }
});

// POST /api/visits — Staff/Admin records a consultation visit & preventive care plan
router.post('/', requireRole('staff', 'admin'), async (req, res, next) => {
  try {
    const { appointmentId, preventiveCare } = req.body || {};
    const clinicalNotes = cleanString(req.body?.clinicalNotes, 10000);
    const medications = parseMedications(req.body?.medications);
    if (
      !isValidObjectId(appointmentId) ||
      !clinicalNotes ||
      String(req.body?.clinicalNotes || '').trim().length > 10000 ||
      medications === null ||
      (preventiveCare !== undefined && (!Array.isArray(preventiveCare) || preventiveCare.length > 20))
    ) {
      return res.status(400).json({ error: 'Valid appointmentId, clinicalNotes, medications, and preventiveCare are required' });
    }

    const appointment = await Appointment.findById(appointmentId).populate('slotId', 'staffId');
    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }
    if (req.user.role === 'staff' && !appointment.slotId?.staffId?.equals(req.user._id)) {
      return res.status(403).json({ error: 'Forbidden: you can only record visits for your own appointments' });
    }
    if (appointment.status === 'Cancelled') {
      return res.status(400).json({ error: 'Cannot create a visit for a cancelled appointment' });
    }

    // Build preventive care items and auto-calculate nextDueDate
    const builtCare = [];
    for (const entry of preventiveCare || []) {
      if (!isPlainObject(entry) || (entry.carePlanItemId && !isValidObjectId(entry.carePlanItemId))) {
        return res.status(400).json({ error: 'Invalid preventive care item' });
      }
      let itemName = cleanString(entry.itemName, 120);
      let intervalDays = boundedNumber(entry.intervalDays, { min: 1, max: 3650, integer: true });

      if (entry.carePlanItemId) {
        const catalogItem = await CarePlanItem.findById(entry.carePlanItemId);
        if (catalogItem) {
          itemName = itemName || catalogItem.name;
          intervalDays = intervalDays || catalogItem.defaultIntervalDays;
        }
      }

      if (!itemName || intervalDays === null) {
        return res.status(400).json({ error: 'Each preventive care item requires itemName and intervalDays >= 1' });
      }

      const nextDueDate = new Date(Date.now() + intervalDays * 86400000);
      builtCare.push({
        carePlanItemId: entry.carePlanItemId || undefined,
        itemName,
        intervalDays,
        nextDueDate,
        confirmedByVet: Boolean(entry.confirmedByVet),
      });
    }

    const visit = await Visit.create({
      appointmentId: appointment._id,
      petId: appointment.petId,
      staffId: req.user._id,
      clinicalNotes,
      medications,
      preventiveCare: builtCare,
      isApproved: false,
    });

    appointment.status = 'Completed';
    appointment.confirmedByStaff = true;
    await appointment.save();

    // Free the slot once the appointment is completed
    await AvailabilitySlot.findByIdAndUpdate(appointment.slotId, {
      $set: { status: 'Available' },
    });

    res.status(201).json({ visit });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'A visit record already exists for this appointment' });
    }
    next(err);
  }
});

// PATCH /api/visits/:id — Staff/Admin edits clinical notes or ownerSummary draft
router.patch('/:id', requireRole('staff', 'admin'), async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid visit id' });
    const visit = await Visit.findById(req.params.id);
    if (!visit) {
      return res.status(404).json({ error: 'Visit not found' });
    }
    if (req.user.role === 'staff' && !visit.staffId.equals(req.user._id)) {
      return res.status(403).json({ error: 'Forbidden: not your visit record' });
    }

    if (req.body?.clinicalNotes !== undefined) {
      const clinicalNotes = cleanString(req.body.clinicalNotes, 10000);
      if (!clinicalNotes || String(req.body.clinicalNotes).trim().length > 10000) {
        return res.status(400).json({ error: 'Invalid clinicalNotes' });
      }
      visit.clinicalNotes = clinicalNotes;
    }
    if (req.body?.medications !== undefined) {
      const medications = parseMedications(req.body.medications);
      if (medications === null) return res.status(400).json({ error: 'Invalid medications' });
      visit.medications = medications;
    }
    if (req.body?.ownerSummary !== undefined) {
      if (typeof req.body.ownerSummary !== 'string' || req.body.ownerSummary.trim().length > 8000) {
        return res.status(400).json({ error: 'Invalid ownerSummary' });
      }
      visit.ownerSummary = req.body.ownerSummary.trim();
    }

    await visit.save();
    res.json({ visit });
  } catch (err) {
    next(err);
  }
});

// POST /api/visits/:id/generate-summary — Calls Gemini AI (or fallback) to draft ownerSummary
router.post('/:id/generate-summary', requireRole('staff', 'admin'), summaryLimiter, async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid visit id' });
    const visit = await Visit.findById(req.params.id).populate('petId', 'name species');
    if (!visit) {
      return res.status(404).json({ error: 'Visit not found' });
    }
    if (req.user.role === 'staff' && !visit.staffId.equals(req.user._id)) {
      return res.status(403).json({ error: 'Forbidden: not your visit record' });
    }

    const { summary, usedFallback } = await generateVisitSummary({
      petName: visit.petId?.name || 'your pet',
      species: visit.petId?.species || 'pet',
      clinicalNotes: visit.clinicalNotes,
      medications: visit.medications,
      preventiveCare: visit.preventiveCare,
    });

    visit.aiSummaryDraft = summary;
    visit.ownerSummary = summary;
    await visit.save();

    res.json({ visit, usedFallback });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/visits/:id/approve — Staff/Admin approves the summary so the Owner can view it
router.patch('/:id/approve', requireRole('staff', 'admin'), async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid visit id' });
    const visit = await Visit.findById(req.params.id);
    if (!visit) {
      return res.status(404).json({ error: 'Visit not found' });
    }
    if (req.user.role === 'staff' && !visit.staffId.equals(req.user._id)) {
      return res.status(403).json({ error: 'Forbidden: not your visit record' });
    }

    const candidate =
      req.body?.ownerSummary !== undefined ? req.body.ownerSummary : visit.ownerSummary || visit.aiSummaryDraft;
    const reviewedSummary = parseSummary(candidate);
    if (!reviewedSummary) {
      return res.status(400).json({
        error: 'Approve karne se pehle mukammal reviewed summary likhein ya generate karein.',
      });
    }
    visit.ownerSummary = reviewedSummary;

    visit.isApproved = true;
    visit.approvedAt = new Date();
    visit.approvedBy = req.user._id;
    await visit.save();

    res.json({ visit });
  } catch (err) {
    next(err);
  }
});

export default router;
