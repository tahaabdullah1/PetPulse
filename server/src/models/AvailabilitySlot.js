import mongoose from 'mongoose';

/**
 * Bookable time window created by Vet/Staff.
 */
const availabilitySlotSchema = new mongoose.Schema(
  {
    staffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    startTime: {
      type: Date,
      required: true,
    },
    endTime: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ['Available', 'Booked', 'Cancelled'],
      default: 'Available',
    },
  },
  { timestamps: true }
);

availabilitySlotSchema.index({ startTime: 1, status: 1 });

export default mongoose.model('AvailabilitySlot', availabilitySlotSchema);
