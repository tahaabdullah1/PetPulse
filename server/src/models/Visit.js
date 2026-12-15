import mongoose from 'mongoose';

/**
 * Clinical consultation record for a single Appointment.
 * `isApproved` gates visibility: owners can only read visits where `isApproved === true`.
 */
const visitSchema = new mongoose.Schema(
  {
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      required: true,
      unique: true, // At most one Visit per Appointment
    },
    petId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Pet',
      required: true,
      index: true,
    },
    staffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    clinicalNotes: {
      type: String,
      required: true,
      maxlength: 10000,
    },
    medications: [
      {
        name: { type: String, required: true, trim: true },
        instructions: { type: String, trim: true, default: '' },
      },
    ],
    preventiveCare: [
      {
        carePlanItemId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'CarePlanItem',
        },
        itemName: { type: String, required: true, trim: true },
        intervalDays: { type: Number, required: true, min: 1 },
        nextDueDate: { type: Date, required: true },
        confirmedByVet: { type: Boolean, default: false },
      },
    ],
    aiSummaryDraft: {
      type: String,
      default: '',
    },
    ownerSummary: {
      type: String,
      default: '',
    },
    isApproved: {
      type: Boolean,
      default: false,
    },
    approvedAt: {
      type: Date,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

export default mongoose.model('Visit', visitSchema);
