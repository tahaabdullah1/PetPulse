import { Router } from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { registrationLimiter } from '../middleware/security.js';

const router = Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('petpulse-dummy-password-for-timing', 10);

function formatUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    address: user.address || '',
    createdAt: user.createdAt || null,
    role: user.role,
    reminderPreferences: user.reminderPreferences,
  };
}

function cleanString(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function cleanPhone(value) {
  if (typeof value !== 'string' || value.length > 32) return null;
  let digits = value.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = `92${digits.slice(1)}`;
  return /^\d{10,15}$/.test(digits) ? `+${digits}` : null;
}

function validEmail(email) {
  return email.length <= 254 && EMAIL_RE.test(email);
}

function validNewPassword(password) {
  return typeof password === 'string' && password.length >= 8 && password.length <= 72;
}

function establishSession(req, res, next, user, status = 200) {
  const finish = () => {
    req.session.userId = user._id;
    req.session.save((err) => {
      if (err) return next(err);
      res.status(status).json({ user: formatUser(user) });
    });
  };
  if (typeof req.session?.regenerate === 'function') {
    req.session.regenerate((err) => {
      if (err) return next(err);
      finish();
    });
  } else {
    finish();
  }
}

router.post('/register', registrationLimiter, async (req, res, next) => {
  try {
    const name = cleanString(req.body?.name, 80);
    const email = cleanString(req.body?.email, 254).toLowerCase();
    const { password } = req.body || {};
    if (name.length < 2 || !validEmail(email) || !validNewPassword(password)) {
      return res.status(400).json({
        error: 'A valid name and email, and a password of 8-72 characters, are required',
      });
    }
    const phone = cleanPhone(req.body?.phone || '');
    if (phone === null) return res.status(400).json({ error: 'Invalid phone number' });
    const address = cleanString(req.body?.address, 300);
    const existing = await User.findOne({ email });
    if (existing) return res.status(409).json({ error: 'Email is already registered' });

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name,
      email,
      passwordHash,
      phone,
      address,
      role: 'owner',
      emailVerified: false,
      authProvider: 'local',
    });
    establishSession(req, res, next, user, 201);
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const email = cleanString(req.body?.email, 254).toLowerCase();
    const { password } = req.body || {};
    if (!validEmail(email) || typeof password !== 'string' || !password || password.length > 256) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    const user = await User.findOne({ email });
    const isMatch = await bcrypt.compare(password, user?.passwordHash || DUMMY_PASSWORD_HASH);
    if (!user?.passwordHash || !isMatch) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    establishSession(req, res, next, user);
  } catch (err) {
    next(err);
  }
});

router.post('/google', async (req, res, next) => {
  try {
    const credential = req.body?.credential;
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      return res.status(503).json({ error: 'Google Sign-In is not configured on the server' });
    }
    if (typeof credential !== 'string' || credential.length < 20 || credential.length > 4096) {
      return res.status(400).json({ error: 'Google credential token is required' });
    }

    // Send the ID token in the POST body, never in a URL/query string.
    const verifyRes = await fetch('https://oauth2.googleapis.com/tokeninfo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ id_token: credential }),
      signal: AbortSignal.timeout(10000),
    });
    const payload = await verifyRes.json().catch(() => ({}));
    const emailVerified = payload.email_verified === true || payload.email_verified === 'true';
    const issuerValid = ['accounts.google.com', 'https://accounts.google.com'].includes(payload.iss);
    const notExpired = Number(payload.exp) > Math.floor(Date.now() / 1000);
    if (
      !verifyRes.ok ||
      payload.aud !== clientId ||
      !emailVerified ||
      !issuerValid ||
      !notExpired ||
      !payload.sub ||
      !payload.email
    ) {
      return res.status(401).json({ error: 'Invalid or unverified Google token' });
    }

    const email = String(payload.email).toLowerCase().trim();
    if (!validEmail(email)) {
      return res.status(401).json({ error: 'Invalid or unverified Google token' });
    }

    let user = await User.findOne({ googleId: payload.sub });
    if (!user) {
      const existingByEmail = await User.findOne({ email });
      if (existingByEmail) {
        // Never grant staff/admin access merely because a Google account has
        // the same email. Owner auto-linking also requires a previously
        // verified local email.
        if (existingByEmail.role !== 'owner' || !existingByEmail.emailVerified) {
          return res.status(409).json({
            error: 'An account with this email already exists. Sign in with its original method.',
          });
        }
        existingByEmail.googleId = payload.sub;
        await existingByEmail.save();
        user = existingByEmail;
      }
    }
    if (user) {
      establishSession(req, res, next, user);
      return;
    }

    user = await User.create({
      name: cleanString(payload.name, 80) || email.split('@')[0],
      email,
      googleId: payload.sub,
      authProvider: 'google',
      emailVerified: true,
      role: 'owner',
    });
    establishSession(req, res, next, user, 201);
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  const isProd = process.env.NODE_ENV === 'production';
  const clear = () => {
    res.clearCookie('petpulse.sid', {
      httpOnly: true,
      sameSite: isProd ? 'none' : 'lax',
      secure: isProd,
      path: '/',
    });
    res.json({ message: 'Logged out' });
  };
  if (!req.session) return clear();
  req.session.destroy((err) => {
    if (err) return res.status(500).json({ error: 'Failed to log out' });
    clear();
  });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: formatUser(req.user) });
});

router.patch('/profile', requireAuth, async (req, res, next) => {
  try {
    const updates = {};
    if (req.body?.name !== undefined) {
      const name = cleanString(req.body.name, 80);
      if (name.length < 2) return res.status(400).json({ error: 'A valid name is required' });
      updates.name = name;
    }
    if (req.body?.phone !== undefined) {
      const phone = cleanPhone(req.body.phone);
      if (phone === null) return res.status(400).json({ error: 'Invalid phone number' });
      updates.phone = phone;
    }
    if (req.body?.address !== undefined) {
      if (typeof req.body.address !== 'string') {
        return res.status(400).json({ error: 'Invalid address' });
      }
      updates.address = cleanString(req.body.address, 300);
    }
    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true, runValidators: true }
    ).select('-passwordHash');
    res.json({ user: formatUser(updated) });
  } catch (err) {
    next(err);
  }
});

router.patch('/preferences', requireAuth, async (req, res, next) => {
  try {
    const { inApp, email, whatsapp, phone, daysBefore } = req.body || {};
    const updates = {};
    if (typeof inApp === 'boolean') updates['reminderPreferences.inApp'] = inApp;
    if (typeof email === 'boolean') updates['reminderPreferences.email'] = email;
    if (typeof whatsapp === 'boolean') updates['reminderPreferences.whatsapp'] = whatsapp;
    if (phone !== undefined) {
      const cleanedPhone = cleanPhone(phone);
      if (cleanedPhone === null) {
        return res.status(400).json({ error: 'Invalid phone number' });
      }
      updates.phone = cleanedPhone;
    }
    if (daysBefore !== undefined) {
      if (!Number.isInteger(daysBefore) || daysBefore < 1 || daysBefore > 30) {
        return res.status(400).json({ error: 'daysBefore must be an integer from 1 to 30' });
      }
      updates['reminderPreferences.daysBefore'] = daysBefore;
    }
    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true, runValidators: true }
    ).select('-passwordHash');
    res.json({ user: formatUser(updated) });
  } catch (err) {
    next(err);
  }
});

export default router;
