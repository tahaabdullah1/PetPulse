import { Router } from 'express';
import Reminder from '../models/Reminder.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { runReminderSweep } from '../services/reminderService.js';
import { reminderSweepLimiter } from '../middleware/security.js';
import { isValidObjectId, parseLimit } from '../middleware/validation.js';

const router = Router();

router.use(requireAuth);

// GET /api/reminders — Logged-in owner fetches their reminders
router.get('/', async (req, res, next) => {
  try {
    const reminders = await Reminder.find({ ownerId: req.user._id })
      .populate('petId', 'name species')
      .sort({ dueDate: 1 })
      .limit(parseLimit(req.query.limit, 100, 200));
    res.json({ reminders });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/reminders/:id/read — Mark a reminder as read
router.patch('/:id/read', async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid reminder id' });
    const reminder = await Reminder.findById(req.params.id);
    if (!reminder) {
      return res.status(404).json({ error: 'Reminder not found' });
    }
    if (!reminder.ownerId.equals(req.user._id)) {
      return res.status(403).json({ error: 'Forbidden: not your reminder' });
    }

    reminder.isRead = true;
    await reminder.save();
    res.json({ reminder });
  } catch (err) {
    next(err);
  }
});

// POST /api/reminders/run — Staff/Admin can trigger a reminder sweep manually for testing
router.post('/run', requireRole('staff', 'admin'), reminderSweepLimiter, async (_req, res, next) => {
  try {
    const result = await runReminderSweep();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
