import { Router } from 'express';
import bcrypt from 'bcryptjs';
import CarePlanItem from '../models/CarePlanItem.js';
import ClinicSetting from '../models/ClinicSetting.js';
import User from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

// --- Care-Item Catalog ---

// GET /api/admin/care-items — Staff & Admins (and Owners) can read active care items
router.get('/care-items', async (req, res, next) => {
  try {
    const filter = req.user.role === 'admin' ? {} : { isActive: true };
    const items = await CarePlanItem.find(filter).sort({ name: 1 });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/care-items — Admin creates a care item
router.post('/care-items', requireRole('admin'), async (req, res, next) => {
  try {
    const { name, defaultIntervalDays, description } = req.body;
    if (!name || !defaultIntervalDays) {
      return res.status(400).json({ error: 'name and defaultIntervalDays are required' });
    }

    const item = await CarePlanItem.create({
      name: name.trim(),
      defaultIntervalDays: Number(defaultIntervalDays),
      description: description?.trim() || '',
    });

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
    const item = await CarePlanItem.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Care item not found' });
    }

    const allowed = ['name', 'defaultIntervalDays', 'description', 'isActive'];
    for (const field of allowed) {
      if (req.body[field] !== undefined) {
        item[field] = req.body[field];
      }
    }

    await item.save();
    res.json({ item });
  } catch (err) {
    next(err);
  }
});

// --- Clinic Settings ---

// GET /api/admin/settings — Read singleton clinic settings (auto-creates defaults if missing)
router.get('/settings', async (_req, res, next) => {
  try {
    let settings = await ClinicSetting.findOne();
    if (!settings) {
      settings = await ClinicSetting.create({});
    }
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

// PUT /api/admin/settings — Admin updates clinic hours & global reminder settings
router.put('/settings', requireRole('admin'), async (req, res, next) => {
  try {
    let settings = await ClinicSetting.findOne();
    if (!settings) {
      settings = new ClinicSetting({});
    }

    const { clinicName, operatingHours, globalReminderSettings } = req.body;
    if (clinicName !== undefined) settings.clinicName = clinicName;
    if (operatingHours) {
      settings.operatingHours = { ...settings.operatingHours.toObject(), ...operatingHours };
    }
    if (globalReminderSettings) {
      settings.globalReminderSettings = {
        ...settings.globalReminderSettings.toObject(),
        ...globalReminderSettings,
      };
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
      .select('-passwordHash')
      .sort({ createdAt: -1 });
    res.json({ staff });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/staff — Admin creates a staff or admin account
router.post('/staff', requireRole('admin'), async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'name, email, and password are required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const assignedRole = role === 'admin' ? 'admin' : 'staff';
    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ error: 'Email is already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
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
