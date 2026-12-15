import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from './models/User.js';
import Pet from './models/Pet.js';
import AvailabilitySlot from './models/AvailabilitySlot.js';
import CarePlanItem from './models/CarePlanItem.js';
import ClinicSetting from './models/ClinicSetting.js';

async function seed() {
  const isProduction = process.env.NODE_ENV === 'production';
  const suppliedPassword = process.env.DEMO_SEED_PASSWORD;
  const demoPassword = suppliedPassword || 'Password123!';

  // Demo accounts are convenient locally, but a known password must never be
  // seeded into production. Production seeding is an explicit two-key opt-in:
  // ALLOW_PRODUCTION_SEED=true plus a unique DEMO_SEED_PASSWORD. The password
  // is intentionally never printed.
  if (isProduction && process.env.ALLOW_PRODUCTION_SEED !== 'true') {
    console.error(
      'Refusing to seed with NODE_ENV=production. ' +
        'Set ALLOW_PRODUCTION_SEED=true and DEMO_SEED_PASSWORD only for a deliberate demo seed.'
    );
    process.exit(1);
  }
  if (isProduction && (!suppliedPassword || suppliedPassword === 'Password123!' || suppliedPassword.length < 12 || suppliedPassword.length > 72)) {
    console.error(
      'Refusing production seed: DEMO_SEED_PASSWORD must be a unique 12-72 character password, not the known demo default.'
    );
    process.exit(1);
  }
  if (!process.env.MONGO_URI || process.env.MONGO_URI.includes('CHANGE_ME')) {
    console.error('Refusing to seed: MONGO_URI is missing or still a placeholder.');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB for seeding...');

  const upsertUser = async ({ name, email, password, role }) => {
    let user = await User.findOne({ email });
    if (!user) {
      const passwordHash = await bcrypt.hash(password, 10);
      user = await User.create({ name, email, passwordHash, role });
    } else if (suppliedPassword) {
      // An explicitly supplied seed password also rotates existing demo
      // accounts away from any previously known/default password.
      user.passwordHash = await bcrypt.hash(password, 10);
      await user.save();
    }
    return user;
  };

  await upsertUser({
    name: 'Clinic Admin',
    email: 'admin@petpulse.local',
    password: demoPassword,
    role: 'admin',
  });

  const staff = await upsertUser({
    name: 'Dr. Sara Vet',
    email: 'vet@petpulse.local',
    password: demoPassword,
    role: 'staff',
  });

  const owner = await upsertUser({
    name: 'Taha Owner',
    email: 'owner@petpulse.local',
    password: demoPassword,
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

  console.log('\nSeed complete! Demo accounts created/updated (password not printed):');
  console.log('  Admin : admin@petpulse.local');
  console.log('  Staff : vet@petpulse.local');
  console.log('  Owner : owner@petpulse.local');

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
