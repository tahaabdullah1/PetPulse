import mongoose from 'mongoose';

/**
 * Short-lived state for a WhatsApp appointment conversation. This lets a
 * reply such as "2" or "YES" be understood in context. Sessions expire
 * automatically; appointments themselves live in the Appointment model.
 */
const whatsAppAppointmentSessionSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true, unique: true, index: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    action: { type: String, enum: ['book', 'cancel', 'reschedule'], required: true },
    step: {
      type: String,
      enum: ['choose_pet', 'choose_slot', 'enter_reason', 'choose_appointment', 'confirm'],
      required: true,
    },
    petOptions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Pet' }],
    slotOptions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'AvailabilitySlot' }],
    appointmentOptions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Appointment' }],
    selectedPetId: { type: mongoose.Schema.Types.ObjectId, ref: 'Pet', default: null },
    selectedSlotId: { type: mongoose.Schema.Types.ObjectId, ref: 'AvailabilitySlot', default: null },
    selectedAppointmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: null },
    reason: { type: String, trim: true, maxlength: 500, default: '' },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

whatsAppAppointmentSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('WhatsAppAppointmentSession', whatsAppAppointmentSessionSchema);
