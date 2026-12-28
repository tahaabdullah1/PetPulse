import cron from 'node-cron';
import nodemailer from 'nodemailer';
import Appointment from '../models/Appointment.js';
import Visit from '../models/Visit.js';
import Reminder from '../models/Reminder.js';
import User from '../models/User.js';

export function createMailer() {
  const { BREVO_SMTP_HOST, BREVO_SMTP_PORT, BREVO_SMTP_USER, BREVO_SMTP_PASS } = process.env;
  if (!BREVO_SMTP_USER || BREVO_SMTP_USER === 'your_brevo_login_email' || !BREVO_SMTP_PASS) {
    return null;
  }
  return nodemailer.createTransport({
    host: BREVO_SMTP_HOST || 'smtp-relay.brevo.com',
    port: Number(BREVO_SMTP_PORT) || 587,
    secure: false,
    auth: {
      user: BREVO_SMTP_USER,
      pass: BREVO_SMTP_PASS,
    },
  });
}

/** Pakistani numbers saved as 03xx must reach WAHA as 923xx@c.us. */
export function normalizeWhatsAppPhone(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = `92${digits.slice(1)}`;
  return /^\d{10,15}$/.test(digits) ? digits : '';
}

export async function sendWhatsAppViaWaha({ phone, message }) {
  const baseUrl = process.env.WAHA_API_URL;
  if (!baseUrl || !phone) return false;

  const digits = normalizeWhatsAppPhone(phone);
  if (!digits) return false;

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (process.env.WAHA_API_KEY) {
      headers['X-Api-Key'] = process.env.WAHA_API_KEY;
    }
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/sendText`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        session: process.env.WAHA_SESSION || 'default',
        chatId: `${digits}@c.us`,
        text: message,
      }),
      signal: AbortSignal.timeout(10000),
    });
    return res.ok;
  } catch (err) {
    console.warn('WAHA WhatsApp failed (in-app reminder still saved):', err.message);
    return false;
  }
}

async function createIdempotentReminder({ owner, petId, type, sourceId, dueDate, message, mailer }) {
  const dateKey = new Date(dueDate).toISOString().slice(0, 10);
  const dedupeKey = `${type}:${sourceId}:${dateKey}`;

  const existing = await Reminder.findOne({ dedupeKey });
  if (existing) return null;

  let emailSent = false;
  if (mailer && owner.reminderPreferences?.email && owner.email) {
    try {
      await mailer.sendMail({
        from: process.env.MAIL_FROM || 'PetPulse Clinic <no-reply@petpulse.local>',
        to: owner.email,
        subject: `PetPulse Reminder: ${type}`,
        text: message,
      });
      emailSent = true;
    } catch (err) {
      console.warn('Brevo email failed (in-app reminder still saved):', err.message);
    }
  }

  if (owner.reminderPreferences?.whatsapp && owner.phone) {
    await sendWhatsAppViaWaha({ phone: owner.phone, message: `PetPulse ${type}: ${message}` });
  }

  try {
    return await Reminder.create({
      ownerId: owner._id,
      petId,
      type,
      sourceId,
      dedupeKey,
      message,
      dueDate,
      emailSent,
    });
  } catch (err) {
    if (err.code === 11000) return null;
    throw err;
  }
}

/**
 * Sweeps upcoming Booked appointments and vet-confirmed preventive care due dates
 * and creates idempotent in-app (and optional email) reminders.
 */
export async function runReminderSweep() {
  const now = new Date();
  const maxLookahead = new Date(now.getTime() + 30 * 86400000);
  const mailer = createMailer();
  let createdCount = 0;

  // 1. Upcoming Booked Appointments
  const appointments = await Appointment.find({ status: 'Booked' })
    .populate('slotId', 'startTime')
    .populate('petId', 'name')
    .populate('ownerId', 'email phone reminderPreferences');

  for (const appt of appointments) {
    const startTime = appt.slotId?.startTime;
    const owner = appt.ownerId;
    if (!startTime || !owner || owner.reminderPreferences?.inApp === false) continue;

    const daysBefore = owner.reminderPreferences?.daysBefore ?? 3;
    const cutoff = new Date(now.getTime() + daysBefore * 86400000);
    if (startTime >= now && startTime <= cutoff) {
      const created = await createIdempotentReminder({
        owner,
        petId: appt.petId._id,
        type: 'Appointment',
        sourceId: appt._id,
        dueDate: startTime,
        message: `Upcoming appointment for ${appt.petId.name} (${appt.reason}) on ${startTime.toLocaleString()}.`,
        mailer,
      });
      if (created) createdCount++;
    }
  }

  // 2. Confirmed Preventive Care Items from Approved Visits
  const visits = await Visit.find({
    isApproved: true,
    'preventiveCare.nextDueDate': { $gte: now, $lte: maxLookahead },
  }).populate('petId', 'name ownerId');

  for (const visit of visits) {
    if (!visit.petId?.ownerId) continue;
    const owner = await User.findById(visit.petId.ownerId);
    if (!owner || owner.reminderPreferences?.inApp === false) continue;

    const daysBefore = owner.reminderPreferences?.daysBefore ?? 3;
    const cutoff = new Date(now.getTime() + daysBefore * 86400000);

    for (const item of visit.preventiveCare) {
      if (!item.confirmedByVet) continue;
      if (item.nextDueDate >= now && item.nextDueDate <= cutoff) {
        const created = await createIdempotentReminder({
          owner,
          petId: visit.petId._id,
          type: 'CarePlan',
          sourceId: item._id,
          dueDate: item.nextDueDate,
          message: `Preventive care due soon for ${visit.petId.name}: ${item.itemName} on ${new Date(
            item.nextDueDate
          ).toLocaleDateString()}.`,
          mailer,
        });
        if (created) createdCount++;
      }
    }
  }

  return { createdCount };
}

/**
 * Starts the hourly reminder cron job.
 */
export function startReminderCron() {
  cron.schedule('0 * * * *', async () => {
    try {
      const { createdCount } = await runReminderSweep();
      if (createdCount > 0) {
        console.log(`Reminder cron created ${createdCount} reminder(s).`);
      }
    } catch (err) {
      console.error('Reminder cron error:', err);
    }
  });
}
