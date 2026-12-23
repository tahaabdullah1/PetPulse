import mongoose from 'mongoose';

/**
 * Appointment linking one Pet + Owner to one AvailabilitySlot.
 * Partial unique index prevents double-booking active slots while allowing re-booking after cancellation.
 */
const appointmentSchema = new mongoose.Schema(
  {
    slotId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AvailabilitySlot',
      required: true,
    },
    petId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Pet',
      required: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    status: {
      type: String,
      enum: ['Booked', 'Completed', 'Cancelled', 'Expired'],
      default: 'Booked',
    },
    confirmedByStaff: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

// Enforce 1 active booking per slot at the database level (completed/cancelled appointments free the slot)
appointmentSchema.index(
  { slotId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'Booked' },
  }
);

export default mongoose.model('Appointment', appointmentSchema);
