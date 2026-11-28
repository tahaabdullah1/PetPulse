import mongoose from 'mongoose';

/**
 * Singleton-style clinic configuration managed by Admins.
 */
const clinicSettingSchema = new mongoose.Schema(
  {
    clinicName: {
      type: String,
      default: 'PetPulse Veterinary Clinic',
      trim: true,
    },
    operatingHours: {
      openTime: { type: String, default: '09:00' },
      closeTime: { type: String, default: '17:00' },
      workingDays: {
        type: [String],
        default: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      },
    },
    globalReminderSettings: {
      enabled: { type: Boolean, default: true },
      defaultDaysBefore: { type: Number, default: 3, min: 1, max: 30 },
    },
  },
  { timestamps: true }
);

export default mongoose.model('ClinicSetting', clinicSettingSchema);
