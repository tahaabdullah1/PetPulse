import mongoose from 'mongoose';

/**
 * Clinic-wide preventive care catalog item managed by Admins (e.g., Rabies Vaccine, Deworming).
 */
const carePlanItemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    defaultIntervalDays: {
      type: Number,
      required: true,
      min: 1,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

export default mongoose.model('CarePlanItem', carePlanItemSchema);
