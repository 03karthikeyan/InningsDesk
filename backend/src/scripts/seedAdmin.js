import dotenv from 'dotenv';
import { z } from 'zod';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { USER_ROLES } from '../constants/index.js';
import { User } from '../models/User.js';
import { logger } from '../utils/logger.js';

dotenv.config();

const seedEnvSchema = z.object({
  MONGODB_URI: z.string().trim().min(1, 'MONGODB_URI is required'),
  ADMIN_SEED_NAME: z.string().trim().min(2).max(80).default('InningsDesk Admin'),
  ADMIN_SEED_EMAIL: z.string().trim().toLowerCase().email('Valid ADMIN_SEED_EMAIL is required'),
  ADMIN_SEED_PASSWORD: z
    .string()
    .min(8, 'ADMIN_SEED_PASSWORD must be at least 8 characters')
    .max(128),
});

async function run() {
  const parsed = seedEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Missing or invalid admin seed env vars: ${details}`);
  }

  const { MONGODB_URI, ADMIN_SEED_NAME, ADMIN_SEED_EMAIL, ADMIN_SEED_PASSWORD } = parsed.data;

  await connectDatabase(MONGODB_URI);

  const existing = await User.findOne({ email: ADMIN_SEED_EMAIL });
  const passwordHash = await User.hashPassword(ADMIN_SEED_PASSWORD);

  if (existing) {
    existing.name = ADMIN_SEED_NAME;
    existing.role = USER_ROLES.ADMIN;
    existing.passwordHash = passwordHash;
    existing.isActive = true;
    await existing.save();
    logger.info('Existing admin account updated', { email: ADMIN_SEED_EMAIL });
  } else {
    await User.create({
      name: ADMIN_SEED_NAME,
      email: ADMIN_SEED_EMAIL,
      passwordHash,
      role: USER_ROLES.ADMIN,
      isActive: true,
    });
    logger.info('Initial admin account created', { email: ADMIN_SEED_EMAIL });
  }

  await disconnectDatabase();
}

run().catch(async (error) => {
  logger.error('Admin seed failed', { message: error.message });
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
