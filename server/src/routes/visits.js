import { Router } from 'express';
import Appointment from '../models/Appointment.js';
import AvailabilitySlot from '../models/AvailabilitySlot.js';
import CarePlanItem from '../models/CarePlanItem.js';
import Visit from '../models/Visit.js';
import Pet from '../models/Pet.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { generateVisitSummary } from '../services/aiService.js';

const router = Router();

router.use(requireAuth);

// GET /api/visits?appointmentId=... or ?petId=...
router.get('/', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.appointmentId) filter.appointmentId = req.query.appointmentId;
    if (req.query.petId) filter.petId = req.query.petId;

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
      .sort({ createdAt: -1 });

    res.json({ visits });
  } catch (err) {
    next(err);
  }
});

// POST /api/visits — Staff/Admin records a consultation visit & preventive care plan
router.post('/', requireRole('staff', 'admin'), async (req, res, next) => {
  try {
    const { appointmentId, clinicalNotes, medications, preventiveCare } = req.body;
    if (!appointmentId || !clinicalNotes) {
      return res.status(400).json({ error: 'appointmentId and clinicalNotes are required' });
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
      let itemName = entry.itemName;
      let intervalDays = Number(entry.intervalDays);

      if (entry.carePlanItemId) {
        const catalogItem = await CarePlanItem.findById(entry.carePlanItemId);
        if (catalogItem) {
          itemName = itemName || catalogItem.name;
          intervalDays = intervalDays || catalogItem.defaultIntervalDays;
        }
      }

      if (!itemName || !intervalDays || intervalDays < 1) {
        return res.status(400).json({ error: 'Each preventive care item requires itemName and intervalDays >= 1' });
      }

      const nextDueDate = new Date(Date.now() + intervalDays * 86400000);
      builtCare.push({
        carePlanItemId: entry.carePlanItemId || undefined,
        itemName: itemName.trim(),
        intervalDays,
        nextDueDate,
        confirmedByVet: Boolean(entry.confirmedByVet),
      });
    }

    const visit = await Visit.create({
      appointmentId: appointment._id,
      petId: appointment.petId,
      staffId: req.user._id,
      clinicalNotes: clinicalNotes.trim(),
      medications: medications || [],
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
    const visit = await Visit.findById(req.params.id);
    if (!visit) {
      return res.status(404).json({ error: 'Visit not found' });
    }
    if (req.user.role === 'staff' && !visit.staffId.equals(req.user._id)) {
      return res.status(403).json({ error: 'Forbidden: not your visit record' });
    }

    const allowed = ['clinicalNotes', 'medications', 'ownerSummary'];
    for (const field of allowed) {
      if (req.body[field] !== undefined) {
        visit[field] = req.body[field];
      }
    }

    await visit.save();
    res.json({ visit });
  } catch (err) {
    next(err);
  }
});

// POST /api/visits/:id/generate-summary — Calls Gemini AI (or fallback) to draft ownerSummary
router.post('/:id/generate-summary', requireRole('staff', 'admin'), async (req, res, next) => {
  try {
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
    const visit = await Visit.findById(req.params.id);
    if (!visit) {
      return res.status(404).json({ error: 'Visit not found' });
    }
    if (req.user.role === 'staff' && !visit.staffId.equals(req.user._id)) {
      return res.status(403).json({ error: 'Forbidden: not your visit record' });
    }

    if (req.body.ownerSummary !== undefined) {
      visit.ownerSummary = req.body.ownerSummary;
    } else if (!visit.ownerSummary) {
      visit.ownerSummary = visit.aiSummaryDraft || visit.clinicalNotes;
    }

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
