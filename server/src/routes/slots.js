import { Router } from 'express';
import AvailabilitySlot from '../models/AvailabilitySlot.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

// GET /api/slots — List availability slots (defaults to Available; staff/admin can pass ?status=all)
router.get('/', async (req, res, next) => {
  try {
    const { status } = req.query;
    const filter = {};

    if (status === 'all' && req.user.role !== 'owner') {
      // Staff/admin see all statuses
    } else if (status && status !== 'all') {
      filter.status = status;
    } else {
      filter.status = 'Available';
      filter.startTime = { $gte: new Date() };
    }

    const slots = await AvailabilitySlot.find(filter)
      .populate('staffId', 'name email')
      .sort({ startTime: 1 });

    res.json({ slots });
  } catch (err) {
    next(err);
  }
});

// POST /api/slots — Staff/Admin creates one or more availability slots
router.post('/', requireRole('staff', 'admin'), async (req, res, next) => {
  try {
    const { startTime, endTime } = req.body;
    if (!startTime || !endTime) {
      return res.status(400).json({ error: 'startTime and endTime are required' });
    }

    const start = new Date(startTime);
    const end = new Date(endTime);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) {
      return res.status(400).json({ error: 'Valid startTime < endTime is required' });
    }

    const slot = await AvailabilitySlot.create({
      staffId: req.user._id,
      startTime: start,
      endTime: end,
      status: 'Available',
    });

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
