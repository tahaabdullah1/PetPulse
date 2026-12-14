import 'dotenv/config';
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
import { authLimiter, corsOptions, guidanceLimiter, securityHeaders } from './middleware/security.js';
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

if (!MONGO_URI) {
  console.error('Missing MONGO_URI in .env. Copy .env.example to .env and fill in your MongoDB Atlas URI.');
  process.exit(1);
}

app.use(securityHeaders);
app.use(cors(corsOptions()));
app.use(express.json({ limit: '2mb' }));

app.use(
  session({
    name: 'petpulse.sid',
    secret: process.env.SESSION_SECRET || 'dev_secret_change_me',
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

// Central error handler
app.use((err, _req, res, _next) => {
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({ error: err.message || 'Internal server error' });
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
