import mongoose from 'mongoose';

/**
 * Pet profile owned by a single User (role: 'owner').
 */
const petSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    species: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
    },
    breed: {
      type: String,
      trim: true,
      default: '',
    },
    ageYears: {
      type: Number,
      min: 0,
      default: 0,
    },
    weightKg: {
      type: Number,
      min: 0,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    imageUrl: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

export default mongoose.model('Pet', petSchema);
