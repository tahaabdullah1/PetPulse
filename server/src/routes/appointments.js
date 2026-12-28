import { Router } from 'express';
import Appointment from '../models/Appointment.js';
import AvailabilitySlot from '../models/AvailabilitySlot.js';
import Pet from '../models/Pet.js';
import User from '../models/User.js';
import { bookingConfirmationsEnabled, sendBookingConfirmation } from '../services/bookingConfirmationService.js';
import { normalizeWhatsAppPhone } from '../services/reminderService.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { cleanString, isValidObjectId, parseLimit } from '../middleware/validation.js';

const router = Router();

router.use(requireAuth);

// GET /api/appointments — Owners see their own; Staff/Admin see clinic queue (optional ?status=Booked&date=YYYY-MM-DD)
router.get('/', async (req, res, next) => {
  try {
    const filter = req.user.role === 'owner' ? { ownerId: req.user._id } : {};

    if (req.query.status) {
      if (!['Booked', 'Completed', 'Cancelled', 'Expired'].includes(req.query.status)) {
        return res.status(400).json({ error: 'Invalid appointment status' });
      }
      filter.status = req.query.status;
    }
    if (req.query.date && !/^\d{4}-\d{2}-\d{2}$/.test(req.query.date)) {
      return res.status(400).json({ error: 'date must use YYYY-MM-DD' });
    }

    // Auto-expire: booked appointments whose slot time has passed with no visit
    // recorded become Expired (no-show), so they leave the active queue.
    const pastSlots = await AvailabilitySlot.find({ endTime: { $lt: new Date() } }).select('_id');
    if (pastSlots.length) {
      await Appointment.updateMany(
        { status: 'Booked', slotId: { $in: pastSlots.map((s) => s._id) } },
        { $set: { status: 'Expired' } }
      );
    }

    let appointments = await Appointment.find(filter)
      .populate('petId', 'name species breed ageYears')
      .populate('ownerId', 'name')
      .populate({
        path: 'slotId',
        select: 'startTime endTime status staffId',
        populate: { path: 'staffId', select: 'name' },
      })
      .sort({ createdAt: -1 })
      .limit(parseLimit(req.query.limit, 200, 500));

    if (req.user.role === 'staff') {
      appointments = appointments.filter(
        (appt) => appt.slotId?.staffId?._id?.equals(req.user._id) || appt.slotId?.staffId?.equals?.(req.user._id)
      );
    }

    if (req.query.date) {
      const targetDay = req.query.date; // YYYY-MM-DD
      appointments = appointments.filter((appt) => {
        if (!appt.slotId?.startTime) return false;
        return appt.slotId.startTime.toISOString().slice(0, 10) === targetDay;
      });
    }

    res.json({ appointments });
  } catch (err) {
    next(err);
  }
});

// POST /api/appointments — Atomic slot lock ensures zero double-bookings
router.post('/', requireRole('owner'), async (req, res, next) => {
  let lockedSlot = null;
  try {
    const { slotId, petId } = req.body || {};
    const reason = cleanString(req.body?.reason, 500);
    if (!isValidObjectId(slotId) || !isValidObjectId(petId) || reason.length < 2 || String(req.body?.reason || '').trim().length > 500) {
      return res.status(400).json({ error: 'Valid slotId, petId, and a reason up to 500 characters are required' });
    }

    const pet = await Pet.findById(petId);
    if (!pet || !pet.ownerId.equals(req.user._id)) {
      return res.status(403).json({ error: 'You can only book appointments for your own pets' });
    }

    // Atomic check-and-lock: only succeeds if the slot is Available and not expired
    lockedSlot = await AvailabilitySlot.findOneAndUpdate(
      { _id: slotId, status: 'Available', endTime: { $gt: new Date() } },
      { $set: { status: 'Booked' } },
      { new: true }
    );

    if (!lockedSlot) {
      return res.status(409).json({ error: 'Slot is no longer available' });
    }

    const appointment = await Appointment.create({
      slotId: lockedSlot._id,
      petId: pet._id,
      ownerId: req.user._id,
      reason,
      status: 'Booked',
    });

    // Personal confirmation to the owner's email + WhatsApp. Fire-and-forget:
    // a messaging failure must never fail a successful booking, and these
    // messages are not posted to Chatwoot (owner's private information).
    const staff = lockedSlot.staffId ? await User.findById(lockedSlot.staffId).select('name') : null;
    void sendBookingConfirmation({
      owner: req.user,
      pet,
      slot: lockedSlot,
      staffName: staff?.name || '',
      reason,
    }).catch((err) => console.warn('Booking confirmation failed (booking still saved):', err.message));

    res.status(201).json({
      appointment,
      confirmation: {
        enabled: bookingConfirmationsEnabled(),
        email: Boolean(req.user.email),
        whatsapp: Boolean(normalizeWhatsAppPhone(req.user.phone)),
      },
    });
  } catch (err) {
    // Roll back slot lock if appointment creation failed (e.g., duplicate key 11000)
    if (lockedSlot) {
      await AvailabilitySlot.findByIdAndUpdate(lockedSlot._id, {
        $set: { status: 'Available' },
      });
    }
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Slot is already booked' });
    }
    next(err);
  }
});

// PATCH /api/appointments/:id/cancel — Owner or Staff/Admin cancels a Booked appointment and frees the slot
router.patch('/:id/cancel', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid appointment id' });
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }
    if (req.user.role === 'owner' && !appointment.ownerId.equals(req.user._id)) {
      return res.status(403).json({ error: 'Forbidden: not your appointment' });
    }
    if (req.user.role === 'staff') {
      const slot = await AvailabilitySlot.findById(appointment.slotId);
      if (!slot || !slot.staffId.equals(req.user._id)) {
        return res.status(403).json({ error: 'Forbidden: not your assigned appointment' });
      }
    }
    if (appointment.status !== 'Booked') {
      return res.status(400).json({ error: `Cannot cancel a ${appointment.status} appointment` });
    }

    appointment.status = 'Cancelled';
    await appointment.save();

    await AvailabilitySlot.findByIdAndUpdate(appointment.slotId, {
      $set: { status: 'Available' },
    });

    res.json({ appointment });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/appointments/:id/confirm — Staff/Admin confirms an appointment
router.patch('/:id/confirm', requireRole('staff', 'admin'), async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid appointment id' });
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }
    if (req.user.role === 'staff') {
      const slot = await AvailabilitySlot.findById(appointment.slotId);
      if (!slot || !slot.staffId.equals(req.user._id)) {
        return res.status(403).json({ error: 'Forbidden: not your assigned appointment' });
      }
    }
    if (appointment.status !== 'Booked') {
      return res.status(400).json({ error: 'Only booked appointments can be confirmed' });
    }

    appointment.confirmedByStaff = true;
    await appointment.save();

    res.json({ appointment });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/appointments/:id — Staff/Admin removes an appointment from the queue
router.delete('/:id', requireRole('staff', 'admin'), async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid appointment id' });
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) return res.status(404).json({ error: 'Appointment not found' });
    if (req.user.role === 'staff') {
      const slot = await AvailabilitySlot.findById(appointment.slotId);
      if (!slot || !slot.staffId.equals(req.user._id)) {
        return res.status(403).json({ error: 'Forbidden: not your assigned appointment' });
      }
    }
    if (appointment.status === 'Completed') {
      return res.status(400).json({ error: 'Completed appointments cannot be deleted' });
    }
    await appointment.deleteOne();
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
