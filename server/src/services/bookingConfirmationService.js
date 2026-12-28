import { createMailer, normalizeWhatsAppPhone, sendWhatsAppViaWaha } from './reminderService.js';

/**
 * Booking confirmations go directly to the owner's personal email (Brevo)
 * and personal WhatsApp number (WAHA). They are deliberately NOT posted to
 * Chatwoot: a confirmation is the owner's private information, while
 * Chatwoot is only for conversations the owner starts with the clinic.
 *
 * Reversible without a code change: set BOOKING_CONFIRMATIONS_ENABLED=false
 * in deploy/.env and recreate the api container to stop these messages.
 */
export function bookingConfirmationsEnabled() {
  return String(process.env.BOOKING_CONFIRMATIONS_ENABLED ?? 'true').toLowerCase() !== 'false';
}

export function formatAppointmentTime(startTime, endTime) {
  const fmt = new Intl.DateTimeFormat('en-PK', {
    timeZone: 'Asia/Karachi',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  const timeFmt = new Intl.DateTimeFormat('en-PK', {
    timeZone: 'Asia/Karachi',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  const start = fmt.format(new Date(startTime));
  return endTime ? `${start} to ${timeFmt.format(new Date(endTime))} (PKT)` : `${start} (PKT)`;
}

export function buildConfirmationText({ owner, pet, slot, staffName, reason }) {
  const lines = [
    `Assalam-o-Alaikum ${owner.name},`,
    '',
    `Your PetPulse appointment for ${pet.name} is booked.`,
    `Date & time: ${formatAppointmentTime(slot.startTime, slot.endTime)}`,
  ];
  if (staffName) lines.push(`Vet: ${staffName}`);
  if (reason) lines.push(`Reason: ${reason}`);
  lines.push('', 'Please arrive a few minutes early. If you need to change this appointment, cancel it from your PetPulse portal and book a new slot.', '', 'PetPulse Veterinary Clinic');
  return lines.join('\n');
}

/**
 * Sends the confirmation on both channels. Never throws: a failed message
 * must not fail or roll back a successful booking. Returns per-channel
 * status so the caller can log it.
 */
export async function sendBookingConfirmation({ owner, pet, slot, staffName, reason }) {
  const result = { email: 'skipped', whatsapp: 'skipped' };
  if (!bookingConfirmationsEnabled()) return { ...result, email: 'disabled', whatsapp: 'disabled' };

  const text = buildConfirmationText({ owner, pet, slot, staffName, reason });
  const tasks = [];

  const mailer = createMailer();
  if (mailer && owner.email) {
    tasks.push(
      mailer
        .sendMail({
          from: process.env.MAIL_FROM || 'PetPulse Clinic <no-reply@petpulse.local>',
          to: owner.email,
          subject: `PetPulse appointment booked for ${pet.name}`,
          text,
        })
        .then(() => { result.email = 'sent'; })
        .catch((err) => {
          result.email = 'failed';
          console.warn('Booking confirmation email failed (booking still saved):', err.message);
        })
    );
  }

  const phone = normalizeWhatsAppPhone(owner.phone);
  if (phone) {
    tasks.push(
      sendWhatsAppViaWaha({ phone, message: text }).then((ok) => {
        result.whatsapp = ok ? 'sent' : 'failed';
      })
    );
  }

  await Promise.allSettled(tasks);
  return result;
}
