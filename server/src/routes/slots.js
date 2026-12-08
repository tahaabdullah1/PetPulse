import { Router } from 'express';
import AvailabilitySlot from '../models/AvailabilitySlot.js';
import User from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

// GET /api/slots — List availability slots (defaults to Available; staff/admin can pass ?status=all)
router.get('/', async (req, res, next) => {
  try {
    const { status, staffId } = req.query;
    const filter = {};

    if (req.user.role === 'staff') {
      filter.staffId = req.user._id;
    } else if (staffId) {
      filter.staffId = staffId;
    }

    if (status === 'all' && req.user.role !== 'owner') {
      // Staff/admin see all statuses
    } else if (status && status !== 'all') {
      filter.status = status;
    } else {
      filter.status = 'Available';
      filter.endTime = { $gt: new Date() };
    }

    const slots = await AvailabilitySlot.find(filter)
      .populate('staffId', 'name email role')
      .sort({ startTime: 1 });

    res.json({ slots });
  } catch (err) {
    next(err);
  }
});

// POST /api/slots — Staff/Admin creates an availability slot for a specific doctor
router.post('/', requireRole('staff', 'admin'), async (req, res, next) => {
  try {
    const { startTime, endTime, staffId } = req.body;
    if (!startTime || !endTime) {
      return res.status(400).json({ error: 'startTime and endTime are required' });
    }

    const start = new Date(startTime);
    const end = new Date(endTime);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) {
      return res.status(400).json({ error: 'Valid startTime < endTime is required' });
    }
    if (end <= new Date()) {
      return res.status(400).json({ error: 'Slot endTime must be in the future' });
    }

    // Admin can assign a slot to any staff/admin doctor; staff creates for themselves
    const targetStaffId = req.user.role === 'admin' && staffId ? staffId : req.user._id;

    const doctor = await User.findById(targetStaffId).select('name email role');
    if (!doctor || !['staff', 'admin'].includes(doctor.role)) {
      return res.status(400).json({ error: 'Selected doctor must be a valid staff or admin user' });
    }

    // Prevent overlapping slots for the same doctor
    const overlapping = await AvailabilitySlot.findOne({
      staffId: targetStaffId,
      status: { $ne: 'Cancelled' },
      startTime: { $lt: end },
      endTime: { $gt: start },
    });

    if (overlapping) {
      return res.status(409).json({
        error: `${doctor.name} already has a slot during this time window`,
      });
    }

    const created = await AvailabilitySlot.create({
      staffId: targetStaffId,
      startTime: start,
      endTime: end,
      status: 'Available',
    });

    const slot = await AvailabilitySlot.findById(created._id).populate('staffId', 'name email role');
    res.status(201).json({ slot });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/slots/:id — Staff/Admin can remove an unbooked slot
router.delete('/:id', requireRole('staff', 'admin'), async (req, res, next) => {
  try {
    const slot = await AvailabilitySlot.findById(req.params.id);
    if (!slot) {
      return res.status(404).json({ error: 'Slot not found' });
    }
    if (req.user.role === 'staff' && !slot.staffId.equals(req.user._id)) {
      return res.status(403).json({ error: 'You can only delete your own slots' });
    }
    if (slot.status === 'Booked') {
      return res.status(409).json({ error: 'Cannot delete a booked slot' });
    }

    await slot.deleteOne();
    res.json({ message: 'Slot deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
