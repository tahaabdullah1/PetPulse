import { Router } from 'express';
import bcrypt from 'bcryptjs';
import CarePlanItem from '../models/CarePlanItem.js';
import ClinicSetting from '../models/ClinicSetting.js';
import User from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { boundedNumber, cleanString, isPlainObject, isValidObjectId, parseLimit } from '../middleware/validation.js';

const router = Router();

router.use(requireAuth);

// --- Care-Item Catalog ---

// GET /api/admin/care-items — Staff & Admins (and Owners) can read active care items
router.get('/care-items', async (req, res, next) => {
  try {
    const filter = req.user.role === 'admin' ? {} : { isActive: true };
    const items = await CarePlanItem.find(filter).sort({ name: 1 }).limit(parseLimit(req.query.limit, 100, 200));
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/care-items — Admin creates a care item
router.post('/care-items', requireRole('admin'), async (req, res, next) => {
  try {
    const name = cleanString(req.body?.name, 100);
    const description = cleanString(req.body?.description, 1000);
    const defaultIntervalDays = boundedNumber(req.body?.defaultIntervalDays, { min: 1, max: 3650, integer: true });
    if (!name || defaultIntervalDays === null || (req.body?.description !== undefined && typeof req.body.description !== 'string')) {
      return res.status(400).json({ error: 'A valid name and defaultIntervalDays from 1 to 3650 are required' });
    }

    const item = await CarePlanItem.create({ name, defaultIntervalDays, description });

    res.status(201).json({ item });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Care item with this name already exists' });
    }
    next(err);
  }
});

// PATCH /api/admin/care-items/:id — Admin updates or toggles a care item
router.patch('/care-items/:id', requireRole('admin'), async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid care item id' });
    const item = await CarePlanItem.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Care item not found' });
    }

    if (req.body?.name !== undefined) {
      const name = cleanString(req.body.name, 100);
      if (!name) return res.status(400).json({ error: 'Invalid care item name' });
      item.name = name;
    }
    if (req.body?.defaultIntervalDays !== undefined) {
      const days = boundedNumber(req.body.defaultIntervalDays, { min: 1, max: 3650, integer: true });
      if (days === null) return res.status(400).json({ error: 'Invalid defaultIntervalDays' });
      item.defaultIntervalDays = days;
    }
    if (req.body?.description !== undefined) {
      if (typeof req.body.description !== 'string' || req.body.description.trim().length > 1000) {
        return res.status(400).json({ error: 'Invalid description' });
      }
      item.description = cleanString(req.body.description, 1000);
    }
    if (req.body?.isActive !== undefined) {
      if (typeof req.body.isActive !== 'boolean') return res.status(400).json({ error: 'isActive must be boolean' });
      item.isActive = req.body.isActive;
    }

    await item.save();
    res.json({ item });
  } catch (err) {
    next(err);
  }
});

// --- Clinic Settings ---

// GET /api/admin/settings — Admin-only read; GET never writes defaults.
router.get('/settings', requireRole('admin'), async (_req, res, next) => {
  try {
    const settings = (await ClinicSetting.findOne()) || new ClinicSetting({});
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

// PUT /api/admin/settings — Admin updates clinic hours & global reminder settings
router.put('/settings', requireRole('admin'), async (req, res, next) => {
  try {
    let settings = await ClinicSetting.findOne();
    if (!settings) settings = new ClinicSetting({});

    const { clinicName, operatingHours, globalReminderSettings } = req.body || {};
    if (clinicName !== undefined) {
      const cleaned = cleanString(clinicName, 120);
      if (cleaned.length < 2) return res.status(400).json({ error: 'Invalid clinicName' });
      settings.clinicName = cleaned;
    }
    if (operatingHours !== undefined) {
      if (!isPlainObject(operatingHours)) return res.status(400).json({ error: 'Invalid operatingHours' });
      const nextHours = { ...settings.operatingHours.toObject() };
      for (const field of ['openTime', 'closeTime']) {
        if (operatingHours[field] !== undefined) {
          if (typeof operatingHours[field] !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(operatingHours[field])) {
            return res.status(400).json({ error: `Invalid ${field}` });
          }
          nextHours[field] = operatingHours[field];
        }
      }
      if (operatingHours.workingDays !== undefined) {
        const days = operatingHours.workingDays;
        const allowedDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        if (!Array.isArray(days) || days.length > 7 || days.some((day) => !allowedDays.includes(day))) {
          return res.status(400).json({ error: 'Invalid workingDays' });
        }
        nextHours.workingDays = [...new Set(days)];
      }
      if (nextHours.closeTime <= nextHours.openTime) {
        return res.status(400).json({ error: 'closeTime must be after openTime' });
      }
      settings.operatingHours = nextHours;
    }
    if (globalReminderSettings !== undefined) {
      if (!isPlainObject(globalReminderSettings)) {
        return res.status(400).json({ error: 'Invalid globalReminderSettings' });
      }
      const nextReminders = { ...settings.globalReminderSettings.toObject() };
      if (globalReminderSettings.enabled !== undefined) {
        if (typeof globalReminderSettings.enabled !== 'boolean') {
          return res.status(400).json({ error: 'enabled must be boolean' });
        }
        nextReminders.enabled = globalReminderSettings.enabled;
      }
      if (globalReminderSettings.defaultDaysBefore !== undefined) {
        const days = boundedNumber(globalReminderSettings.defaultDaysBefore, { min: 1, max: 30, integer: true });
        if (days === null) return res.status(400).json({ error: 'Invalid defaultDaysBefore' });
        nextReminders.defaultDaysBefore = days;
      }
      settings.globalReminderSettings = nextReminders;
    }

    await settings.save();
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

// --- Staff Management ---

// GET /api/admin/staff — Admin lists staff & admin accounts
router.get('/staff', requireRole('admin'), async (_req, res, next) => {
  try {
    const staff = await User.find({ role: { $in: ['staff', 'admin'] } })
      .select('name email role createdAt')
      .sort({ createdAt: -1 })
      .limit(parseLimit(_req.query.limit, 100, 200));
    res.json({ staff });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/staff — Admin creates a staff or admin account
router.post('/staff', requireRole('admin'), async (req, res, next) => {
  try {
    const name = cleanString(req.body?.name, 80);
    const email = cleanString(req.body?.email, 254).toLowerCase();
    const { password, role } = req.body || {};
    if (
      name.length < 2 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 72 ||
      !['staff', 'admin'].includes(role)
    ) {
      return res.status(400).json({
        error: 'Valid name, email, role, and an 8-72 character password are required',
      });
    }

    const assignedRole = role;
    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ error: 'Email is already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: assignedRole,
    });

    res.status(201).json({
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
