import Appointment from '../models/Appointment.js';
import AvailabilitySlot from '../models/AvailabilitySlot.js';
import Pet from '../models/Pet.js';
import User from '../models/User.js';
import WhatsAppAppointmentSession from '../models/WhatsAppAppointmentSession.js';
import { formatAppointmentTime, sendBookingConfirmation } from './bookingConfirmationService.js';
import { normalizeWhatsAppPhone } from './reminderService.js';

const WEBSITE = 'https://pet-pulse-vert.vercel.app';
const SESSION_MS = 15 * 60 * 1000;
const MAX_OPTIONS = 8;

function detectAction(text) {
  const value = text.toLowerCase();
  if (/\b(cancel|khatam|mansookh)\b/.test(value) && /(appointment|booking|slot|visit)/.test(value)) return 'cancel';
  if (/\b(reschedule|re-schedule|change|badal|tabdeel)\b/.test(value) && /(appointment|booking|slot|time|visit)/.test(value)) return 'reschedule';
  if (/(book|booking|appointment|slot|visit)/.test(value) && /(book|appointment|slot|visit|chahiye|karni|karna|krni|krna)/.test(value)) return 'book';
  return null;
}

function choice(text, max) {
  const match = text.trim().match(/^(\d{1,2})$/);
  if (!match) return null;
  const index = Number(match[1]) - 1;
  return index >= 0 && index < max ? index : null;
}

function isYes(text) {
  return /^(yes|y|han|haan|ji|confirm|ok|theek hai)$/i.test(text.trim());
}

function isNo(text) {
  return /^(no|n|nahi|nahin|cancel|stop|band karo)$/i.test(text.trim());
}

async function saveSession(session) {
  session.expiresAt = new Date(Date.now() + SESSION_MS);
  await session.save();
  return session;
}

async function newSession(owner, phone, action, step) {
  return WhatsAppAppointmentSession.findOneAndUpdate(
    { phone },
    {
      $set: {
        ownerId: owner._id,
        action,
        step,
        petOptions: [],
        slotOptions: [],
        appointmentOptions: [],
        selectedPetId: null,
        selectedSlotId: null,
        selectedAppointmentId: null,
        reason: '',
        expiresAt: new Date(Date.now() + SESSION_MS),
      },
    },
    { new: true, upsert: true }
  );
}

async function availableSlots(excludeSlotId = null) {
  const filter = { status: 'Available', startTime: { $gt: new Date() } };
  if (excludeSlotId) filter._id = { $ne: excludeSlotId };
  return AvailabilitySlot.find(filter).sort({ startTime: 1 }).limit(MAX_OPTIONS).populate('staffId', 'name');
}

function slotLines(slots) {
  return slots
    .map((slot, index) => `${index + 1}. ${formatAppointmentTime(slot.startTime, slot.endTime)}${slot.staffId?.name ? ` — ${slot.staffId.name}` : ''}`)
    .join('\n');
}

async function offerSlots(session, heading) {
  const slots = await availableSlots(session.action === 'reschedule' ? null : null);
  if (!slots.length) {
    await WhatsAppAppointmentSession.deleteOne({ _id: session._id });
    return { handled: true, reply: `Abhi koi available slot nahi hai. Kuch dair baad dobara try karein ya website dekhein: ${WEBSITE}` };
  }
  session.slotOptions = slots.map((slot) => slot._id);
  session.step = 'choose_slot';
  await saveSession(session);
  return {
    handled: true,
    reply: `${heading}\n\n${slotLines(slots)}\n\nSlot ka number likh kar bhejein. Band karne ke liye STOP likhein.`,
  };
}

async function upcomingAppointments(ownerId) {
  const appointments = await Appointment.find({ ownerId, status: 'Booked' })
    .populate('petId', 'name species')
    .populate({ path: 'slotId', populate: { path: 'staffId', select: 'name' } })
    .sort({ createdAt: 1 });
  return appointments
    .filter((appt) => appt.slotId?.startTime && new Date(appt.slotId.startTime) > new Date())
    .sort((a, b) => new Date(a.slotId.startTime) - new Date(b.slotId.startTime))
    .slice(0, MAX_OPTIONS);
}

function appointmentLines(appointments) {
  return appointments
    .map((appt, index) => `${index + 1}. ${appt.petId?.name || 'Pet'} — ${formatAppointmentTime(appt.slotId.startTime, appt.slotId.endTime)}${appt.slotId.staffId?.name ? ` — ${appt.slotId.staffId.name}` : ''}`)
    .join('\n');
}

async function offerAppointments(session, action) {
  const appointments = await upcomingAppointments(session.ownerId);
  if (!appointments.length) {
    await WhatsAppAppointmentSession.deleteOne({ _id: session._id });
    return { handled: true, reply: 'Aap ki koi upcoming booked appointment nahi mili.' };
  }
  session.appointmentOptions = appointments.map((appt) => appt._id);
  session.step = 'choose_appointment';
  await saveSession(session);
  const verb = action === 'cancel' ? 'cancel' : 'reschedule';
  return {
    handled: true,
    reply: `Kaun si appointment ${verb} karni hai?\n\n${appointmentLines(appointments)}\n\nAppointment ka number likh kar bhejein. Band karne ke liye STOP likhein.`,
  };
}

async function startAction(owner, phone, action) {
  if (action === 'book') {
    const pets = await Pet.find({ ownerId: owner._id }).sort({ createdAt: 1 });
    if (!pets.length) {
      return { handled: true, reply: `Appointment book karne se pehle website par apna pet add karein: ${WEBSITE}` };
    }
    const session = await newSession(owner, phone, action, pets.length === 1 ? 'choose_slot' : 'choose_pet');
    if (pets.length === 1) {
      session.selectedPetId = pets[0]._id;
      return offerSlots(session, `${pets[0].name} ke liye available slots ye hain:`);
    }
    session.petOptions = pets.map((pet) => pet._id);
    await saveSession(session);
    const lines = pets.map((pet, index) => `${index + 1}. ${pet.name} (${pet.species})`).join('\n');
    return { handled: true, reply: `Kis pet ki appointment book karni hai?\n\n${lines}\n\nPet ka number likh kar bhejein.` };
  }

  const session = await newSession(owner, phone, action, 'choose_appointment');
  return offerAppointments(session, action);
}

async function confirmBooking(owner, session) {
  const pet = await Pet.findOne({ _id: session.selectedPetId, ownerId: owner._id });
  if (!pet) return { handled: true, reply: 'Pet nahi mila. Dobara appointment book karne ke liye "Appointment book karni hai" likhein.' };

  const lockedSlot = await AvailabilitySlot.findOneAndUpdate(
    { _id: session.selectedSlotId, status: 'Available', startTime: { $gt: new Date() } },
    { $set: { status: 'Booked' } },
    { new: true }
  ).populate('staffId', 'name');

  if (!lockedSlot) {
    session.selectedSlotId = null;
    return offerSlots(session, 'Maazrat, wo slot abhi bhar gaya hai. Ye naye available slots hain:');
  }

  try {
    await Appointment.create({
      slotId: lockedSlot._id,
      petId: pet._id,
      ownerId: owner._id,
      reason: session.reason,
      status: 'Booked',
    });
  } catch (err) {
    await AvailabilitySlot.findByIdAndUpdate(lockedSlot._id, { $set: { status: 'Available' } });
    if (err.code === 11000) {
      session.selectedSlotId = null;
      return offerSlots(session, 'Maazrat, wo slot abhi bhar gaya hai. Ye naye available slots hain:');
    }
    throw err;
  }

  await WhatsAppAppointmentSession.deleteOne({ _id: session._id });
  // The WhatsApp reply below is the WhatsApp confirmation; send only email here.
  void sendBookingConfirmation({
    owner: { ...owner.toObject(), phone: '' },
    pet,
    slot: lockedSlot,
    staffName: lockedSlot.staffId?.name || '',
    reason: session.reason,
  }).catch((err) => console.warn('WhatsApp booking email confirmation failed:', err.message));

  return {
    handled: true,
    reply: `Appointment book ho gayi hai.\n\nPet: ${pet.name}\nDate & time: ${formatAppointmentTime(lockedSlot.startTime, lockedSlot.endTime)}${lockedSlot.staffId?.name ? `\nVet: ${lockedSlot.staffId.name}` : ''}\nReason: ${session.reason}\n\nEmail confirmation bhi bheji jayegi.`,
  };
}

async function confirmCancel(owner, session) {
  const appointment = await Appointment.findOneAndUpdate(
    { _id: session.selectedAppointmentId, ownerId: owner._id, status: 'Booked' },
    { $set: { status: 'Cancelled', confirmedByStaff: false } },
    { new: true }
  ).populate('petId', 'name').populate('slotId');

  await WhatsAppAppointmentSession.deleteOne({ _id: session._id });
  if (!appointment) return { handled: true, reply: 'Ye appointment ab booked nahi hai, is liye cancel nahi ki gayi.' };

  await AvailabilitySlot.findByIdAndUpdate(appointment.slotId._id, { $set: { status: 'Available' } });
  return {
    handled: true,
    reply: `${appointment.petId?.name || 'Pet'} ki appointment cancel ho gayi hai.\nDate & time: ${formatAppointmentTime(appointment.slotId.startTime, appointment.slotId.endTime)}`,
  };
}

async function confirmReschedule(owner, session) {
  const appointment = await Appointment.findOne({ _id: session.selectedAppointmentId, ownerId: owner._id, status: 'Booked' })
    .populate('petId', 'name');
  if (!appointment) {
    await WhatsAppAppointmentSession.deleteOne({ _id: session._id });
    return { handled: true, reply: 'Ye appointment ab booked nahi hai, is liye reschedule nahi ki gayi.' };
  }
  if (String(appointment.slotId) === String(session.selectedSlotId)) {
    return { handled: true, reply: 'Yehi slot pehle se book hai. Koi aur slot chunein ya STOP likhein.' };
  }

  const oldSlotId = appointment.slotId;
  const lockedSlot = await AvailabilitySlot.findOneAndUpdate(
    { _id: session.selectedSlotId, status: 'Available', startTime: { $gt: new Date() } },
    { $set: { status: 'Booked' } },
    { new: true }
  ).populate('staffId', 'name');
  if (!lockedSlot) {
    session.selectedSlotId = null;
    return offerSlots(session, 'Maazrat, wo slot abhi bhar gaya hai. Ye naye available slots hain:');
  }

  const updated = await Appointment.findOneAndUpdate(
    { _id: appointment._id, ownerId: owner._id, status: 'Booked', slotId: oldSlotId },
    { $set: { slotId: lockedSlot._id, confirmedByStaff: false } },
    { new: true }
  );
  if (!updated) {
    await AvailabilitySlot.findByIdAndUpdate(lockedSlot._id, { $set: { status: 'Available' } });
    await WhatsAppAppointmentSession.deleteOne({ _id: session._id });
    return { handled: true, reply: 'Appointment tabdeel ho chuki thi, is liye reschedule nahi kiya gaya. Dobara try karein.' };
  }

  await AvailabilitySlot.findByIdAndUpdate(oldSlotId, { $set: { status: 'Available' } });
  await WhatsAppAppointmentSession.deleteOne({ _id: session._id });
  return {
    handled: true,
    reply: `Appointment reschedule ho gayi hai.\n\nPet: ${appointment.petId?.name || 'Pet'}\nNayi date & time: ${formatAppointmentTime(lockedSlot.startTime, lockedSlot.endTime)}${lockedSlot.staffId?.name ? `\nVet: ${lockedSlot.staffId.name}` : ''}`,
  };
}

async function continueSession(owner, session, text) {
  if (/^(stop|band karo|khatam karo)$/i.test(text.trim())) {
    await WhatsAppAppointmentSession.deleteOne({ _id: session._id });
    return { handled: true, reply: 'Theek hai, appointment wala amal band kar diya gaya hai.' };
  }

  if (session.step === 'choose_pet') {
    const index = choice(text, session.petOptions.length);
    if (index === null) return { handled: true, reply: `Pet ka sahi number likhein, 1 se ${session.petOptions.length} tak.` };
    session.selectedPetId = session.petOptions[index];
    const pet = await Pet.findById(session.selectedPetId).select('name');
    return offerSlots(session, `${pet?.name || 'Pet'} ke liye available slots ye hain:`);
  }

  if (session.step === 'choose_appointment') {
    const index = choice(text, session.appointmentOptions.length);
    if (index === null) return { handled: true, reply: `Appointment ka sahi number likhein, 1 se ${session.appointmentOptions.length} tak.` };
    session.selectedAppointmentId = session.appointmentOptions[index];
    if (session.action === 'reschedule') {
      return offerSlots(session, 'Naya slot chunein. Available slots ye hain:');
    }
    const appointment = await Appointment.findById(session.selectedAppointmentId).populate('petId', 'name').populate('slotId');
    session.step = 'confirm';
    await saveSession(session);
    return {
      handled: true,
      reply: `Kya aap ${appointment.petId?.name || 'pet'} ki ${formatAppointmentTime(appointment.slotId.startTime, appointment.slotId.endTime)} wali appointment cancel karna chahte hain?\n\nConfirm karne ke liye YES likhein, nahi to NO likhein.`,
    };
  }

  if (session.step === 'choose_slot') {
    const index = choice(text, session.slotOptions.length);
    if (index === null) return { handled: true, reply: `Slot ka sahi number likhein, 1 se ${session.slotOptions.length} tak.` };
    session.selectedSlotId = session.slotOptions[index];
    if (session.action === 'book') {
      session.step = 'enter_reason';
      await saveSession(session);
      return { handled: true, reply: 'Visit ki wajah likh kar bhejein, maslan: Annual checkup, Vaccination, ya Not eating.' };
    }
    const [appointment, slot] = await Promise.all([
      Appointment.findById(session.selectedAppointmentId).populate('petId', 'name'),
      AvailabilitySlot.findById(session.selectedSlotId).populate('staffId', 'name'),
    ]);
    session.step = 'confirm';
    await saveSession(session);
    return {
      handled: true,
      reply: `Kya ${appointment.petId?.name || 'pet'} ki appointment ${formatAppointmentTime(slot.startTime, slot.endTime)} par reschedule kar dein?\n\nConfirm karne ke liye YES likhein, nahi to NO likhein.`,
    };
  }

  if (session.step === 'enter_reason') {
    const reason = text.trim();
    if (reason.length < 2 || reason.length > 500) {
      return { handled: true, reply: 'Visit ki wajah thori tafseel se likhein.' };
    }
    session.reason = reason;
    session.step = 'confirm';
    await saveSession(session);
    const [pet, slot] = await Promise.all([
      Pet.findById(session.selectedPetId).select('name'),
      AvailabilitySlot.findById(session.selectedSlotId).populate('staffId', 'name'),
    ]);
    return {
      handled: true,
      reply: `Appointment ki tafseel:\n\nPet: ${pet?.name || 'Pet'}\nDate & time: ${formatAppointmentTime(slot.startTime, slot.endTime)}${slot.staffId?.name ? `\nVet: ${slot.staffId.name}` : ''}\nReason: ${reason}\n\nBook karne ke liye YES likhein, nahi to NO likhein.`,
    };
  }

  if (session.step === 'confirm') {
    if (isNo(text)) {
      await WhatsAppAppointmentSession.deleteOne({ _id: session._id });
      return { handled: true, reply: 'Theek hai, koi tabdeeli nahi ki gayi.' };
    }
    if (!isYes(text)) return { handled: true, reply: 'Confirm karne ke liye YES likhein, nahi to NO likhein.' };
    if (session.action === 'book') return confirmBooking(owner, session);
    if (session.action === 'cancel') return confirmCancel(owner, session);
    return confirmReschedule(owner, session);
  }

  return { handled: false };
}

export async function handleWhatsAppAppointmentMessage({ phone: rawPhone, text: rawText }) {
  const phone = normalizeWhatsAppPhone(rawPhone);
  const text = String(rawText || '').trim();
  if (!phone || !text) return { handled: false };

  const action = detectAction(text);
  const session = await WhatsAppAppointmentSession.findOne({ phone, expiresAt: { $gt: new Date() } });
  if (!action && !session) return { handled: false };

  const variants = [phone, `+${phone}`];
  if (phone.startsWith('92')) variants.push(`0${phone.slice(2)}`);
  const owners = await User.find({ role: 'owner', phone: { $in: variants } });
  if (!owners.length) {
    return {
      handled: true,
      reply: `Is WhatsApp number par PetPulse account nahi mila. Pehle website par account bana kar My Profile mein yehi number add karein: ${WEBSITE}`,
    };
  }
  if (owners.length > 1) {
    return { handled: true, reply: 'Ye WhatsApp number ek se zyada accounts par hai, is liye appointment yahan se tabdeel nahi ki ja sakti. Clinic team se rabta karein.' };
  }

  const owner = owners[0];
  if (action) return startAction(owner, phone, action);
  if (String(session.ownerId) !== String(owner._id)) {
    await WhatsAppAppointmentSession.deleteOne({ _id: session._id });
    return { handled: false };
  }
  return continueSession(owner, session, text);
}
