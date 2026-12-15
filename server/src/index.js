import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import authRoutes from './routes/auth.js';
import petRoutes from './routes/pets.js';
import slotRoutes from './routes/slots.js';
import appointmentRoutes from './routes/appointments.js';
import adminRoutes from './routes/admin.js';
import visitRoutes from './routes/visits.js';
import reminderRoutes from './routes/reminders.js';
import guidanceRoutes from './routes/guidance.js';
import integrationRoutes from './routes/integrations.js';
import {
  authLimiter,
  corsOptions,
  csrfProtection,
  getProductionConfigErrors,
  getProductionConfigWarnings,
  guidanceLimiter,
  securityHeaders,
} from './middleware/security.js';
import Appointment from './models/Appointment.js';
import AvailabilitySlot from './models/AvailabilitySlot.js';
import { startReminderCron } from './services/reminderService.js';

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI;
const isProd = process.env.NODE_ENV === 'production';

if (isProd) {
  app.set('trust proxy', 1);
}

const configErrors = getProductionConfigErrors();
if (configErrors.length > 0) {
  console.error('Refusing to start with unsafe production configuration:');
  for (const error of configErrors) console.error(`- ${error}`);
  process.exit(1);
}
for (const warning of getProductionConfigWarnings()) {
  console.warn(`Configuration warning: ${warning}`);
}
if (!MONGO_URI) {
  console.error('Missing MONGO_URI in .env. Copy .env.example to .env and fill in your MongoDB Atlas URI.');
  process.exit(1);
}
const SESSION_SECRET = process.env.SESSION_SECRET || randomBytes(32).toString('hex');
if (!process.env.SESSION_SECRET) {
  console.warn('SESSION_SECRET is unset; using an ephemeral development secret (sessions reset on restart).');
}

app.use(securityHeaders);
app.use(cors(corsOptions()));
app.use(express.json({ limit: '256kb' }));

app.use(
  session({
    name: 'petpulse.sid',
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ mongoUrl: MONGO_URI }),
    cookie: {
      httpOnly: true,
      sameSite: isProd ? 'none' : 'lax',
      secure: isProd,
      maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
    },
  })
);

app.use('/api', csrfProtection);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'petpulse-server' });
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/pets', petRoutes);
app.use('/api/slots', slotRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/visits', visitRoutes);
app.use('/api/reminders', reminderRoutes);
app.use('/api/guidance', guidanceLimiter, guidanceRoutes);
app.use('/api/integrations', integrationRoutes);

// Central error handler: return safe, stable messages and never leak stack
// traces, database details, or upstream payloads to clients.
app.use((err, _req, res, _next) => {
  console.error(err);
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large' });
  }
  if (err instanceof SyntaxError && err?.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }
  if (err?.name === 'ValidationError') {
    return res.status(400).json({ error: 'Validation failed. Please check the submitted fields.' });
  }
  if (err?.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid identifier or field format' });
  }
  if (err?.code === 11000) {
    return res.status(409).json({ error: 'A record with these unique details already exists' });
  }
  const status = Number.isInteger(err?.status) && err.status >= 400 && err.status < 500 ? err.status : 500;
  return res.status(status).json({
    error: status === 500 ? 'Internal server error' : 'Request could not be completed',
  });
});

async function start() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB');
    await Appointment.syncIndexes();
    // Free any slots whose appointments are already Completed or Cancelled
    const activeBookedSlotIds = await Appointment.distinct('slotId', { status: 'Booked' });
    await AvailabilitySlot.updateMany(
      { status: 'Booked', _id: { $nin: activeBookedSlotIds } },
      { $set: { status: 'Available' } }
    );
    startReminderCron();
    app.listen(PORT, () => {
      console.log(`PetPulse server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
