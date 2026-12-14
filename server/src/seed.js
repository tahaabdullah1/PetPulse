import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from './models/User.js';
import Pet from './models/Pet.js';
import AvailabilitySlot from './models/AvailabilitySlot.js';
import CarePlanItem from './models/CarePlanItem.js';
import ClinicSetting from './models/ClinicSetting.js';

async function seed() {
  // Demo accounts use a known password, so never seed a live database by
  // accident. Set ALLOW_PRODUCTION_SEED=true only for a deliberate first-run
  // seed, then change the demo passwords immediately.
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PRODUCTION_SEED !== 'true') {
    console.error(
      'Refusing to seed with NODE_ENV=production. ' +
        'Set ALLOW_PRODUCTION_SEED=true only if you really intend to create demo accounts.'
    );
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB for seeding...');

  const upsertUser = async ({ name, email, password, role }) => {
    let user = await User.findOne({ email });
    if (!user) {
      const passwordHash = await bcrypt.hash(password, 10);
      user = await User.create({ name, email, passwordHash, role });
    }
    return user;
  };

  await upsertUser({
    name: 'Clinic Admin',
    email: 'admin@petpulse.local',
    password: 'Password123!',
    role: 'admin',
  });

  const staff = await upsertUser({
    name: 'Dr. Sara Vet',
    email: 'vet@petpulse.local',
    password: 'Password123!',
    role: 'staff',
  });

  const owner = await upsertUser({
    name: 'Taha Owner',
    email: 'owner@petpulse.local',
    password: 'Password123!',
    role: 'owner',
  });

  // Seed default pets for demo owner
  const existingPets = await Pet.countDocuments({ ownerId: owner._id });
  if (existingPets === 0) {
    await Pet.insertMany([
      { ownerId: owner._id, name: 'Buddy', species: 'Dog', breed: 'Golden Retriever', ageYears: 3, weightKg: 28 },
      { ownerId: owner._id, name: 'Mittens', species: 'Cat', breed: 'Tabby', ageYears: 2, weightKg: 4.5 },
    ]);
  }

  // Seed care-item catalog
  const catalog = [
    { name: 'Rabies Vaccination', defaultIntervalDays: 365, description: 'Annual rabies booster shot' },
    { name: 'Annual Deworming', defaultIntervalDays: 180, description: 'Broad-spectrum parasite treatment' },
    { name: 'Dental Checkup', defaultIntervalDays: 365, description: 'Routine oral & teeth cleaning' },
    { name: 'Flea & Tick Prevention', defaultIntervalDays: 30, description: 'Monthly topical or chewable dose' },
  ];
  for (const item of catalog) {
    await CarePlanItem.updateOne({ name: item.name }, { $setOnInsert: item }, { upsert: true });
  }

  // Seed upcoming availability slots if fewer than 4 exist
  const openSlots = await AvailabilitySlot.countDocuments({
    status: 'Available',
    startTime: { $gte: new Date() },
  });
  if (openSlots < 4) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setMinutes(0, 0, 0);

    const hours = [10, 11, 14, 15];
    for (const h of hours) {
      const startTime = new Date(tomorrow);
      startTime.setHours(h);
      const endTime = new Date(startTime.getTime() + 30 * 60000);
      await AvailabilitySlot.create({ staffId: staff._id, startTime, endTime, status: 'Available' });
    }
  }

  // Ensure default clinic settings exist
  const settingsCount = await ClinicSetting.countDocuments();
  if (settingsCount === 0) {
    await ClinicSetting.create({});
  }

  console.log('\nSeed complete! Demo accounts (all use password: Password123!):');
  console.log('  Admin : admin@petpulse.local');
  console.log('  Staff : vet@petpulse.local');
  console.log('  Owner : owner@petpulse.local');

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
