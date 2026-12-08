import { Router } from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function formatUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    role: user.role,
    reminderPreferences: user.reminderPreferences,
  };
}

// POST /api/auth/register — Public registration always creates an 'owner' account
router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ error: 'Email is already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      passwordHash,
      role: 'owner',
    });

    req.session.userId = user._id;
    req.session.save((err) => {
      if (err) return next(err);
      res.status(201).json({ user: formatUser(user) });
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    if (!user.passwordHash) {
      return res.status(401).json({ error: 'This account uses Google Sign-In. Please continue with Google.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    req.session.userId = user._id;
    req.session.save((err) => {
      if (err) return next(err);
      res.json({ user: formatUser(user) });
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/google — Verify Google ID token and sign in or create an owner account
router.post('/google', async (req, res, next) => {
  try {
    const { credential } = req.body;
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      return res.status(503).json({ error: 'Google Sign-In is not configured on the server (missing GOOGLE_CLIENT_ID)' });
    }
    if (!credential) {
      return res.status(400).json({ error: 'Google credential token is required' });
    }

    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
    );
    const payload = await verifyRes.json().catch(() => ({}));

    if (!verifyRes.ok || payload.aud !== clientId || payload.email_verified !== 'true' || !payload.email) {
      return res.status(401).json({ error: 'Invalid or unverified Google token' });
    }

    const email = payload.email.toLowerCase().trim();
    let user = await User.findOne({ $or: [{ googleId: payload.sub }, { email }] });

    if (user) {
      if (!user.googleId) {
        user.googleId = payload.sub;
        await user.save();
      }
      req.session.userId = user._id;
      return req.session.save((err) => {
        if (err) return next(err);
        res.json({ user: formatUser(user) });
      });
    }

    user = await User.create({
      name: (payload.name || email.split('@')[0]).trim(),
      email,
      googleId: payload.sub,
      authProvider: 'google',
      role: 'owner',
    });

    req.session.userId = user._id;
    req.session.save((err) => {
      if (err) return next(err);
      res.status(201).json({ user: formatUser(user) });
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: 'Failed to log out' });
    }
    res.clearCookie('petpulse.sid');
    res.json({ message: 'Logged out' });
  });
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: formatUser(req.user) });
});

// PATCH /api/auth/preferences — Update logged-in user's reminder preferences & WhatsApp phone
router.patch('/preferences', requireAuth, async (req, res, next) => {
  try {
    const { inApp, email, whatsapp, phone, daysBefore } = req.body;
    const updates = {};
    if (typeof inApp === 'boolean') updates['reminderPreferences.inApp'] = inApp;
    if (typeof email === 'boolean') updates['reminderPreferences.email'] = email;
    if (typeof whatsapp === 'boolean') updates['reminderPreferences.whatsapp'] = whatsapp;
    if (typeof phone === 'string') updates.phone = phone.replace(/[^\d+]/g, '').trim();
    if (typeof daysBefore === 'number' && daysBefore >= 1 && daysBefore <= 30) {
      updates['reminderPreferences.daysBefore'] = daysBefore;
    }

    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true }
    ).select('-passwordHash');

    res.json({ user: formatUser(updated) });
  } catch (err) {
    next(err);
  }
});

export default router;
