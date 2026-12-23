import crypto from 'node:crypto';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().max(65535).default(5000),
  MONGODB_URI: z.string().trim().optional().default(''),
  JWT_ACCESS_SECRET: z.string().trim().optional().default(''),
  JWT_REFRESH_SECRET: z.string().trim().optional().default(''),
  JWT_ACCESS_EXPIRES_IN: z.string().trim().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().trim().default('7d'),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === 'true')),
  CORS_ORIGINS: z.string().trim().default('http://localhost:5173'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  throw new Error(`Invalid environment configuration: ${details}`);
}

const raw = parsed.data;
const isProduction = raw.NODE_ENV === 'production';

if (isProduction) {
  if (!raw.MONGODB_URI) {
    throw new Error('Invalid environment configuration: MONGODB_URI is required in production');
  }
  if (!raw.JWT_ACCESS_SECRET || raw.JWT_ACCESS_SECRET.length < 32) {
    throw new Error(
      'Invalid environment configuration: JWT_ACCESS_SECRET (min 32 chars) is required in production'
    );
  }
  if (!raw.JWT_REFRESH_SECRET || raw.JWT_REFRESH_SECRET.length < 32) {
    throw new Error(
      'Invalid environment configuration: JWT_REFRESH_SECRET (min 32 chars) is required in production'
    );
  }
}

// Generate ephemeral per-process secrets only outside production so no secrets are hardcoded.
const jwtAccessSecret = raw.JWT_ACCESS_SECRET || crypto.randomBytes(48).toString('hex');
const jwtRefreshSecret = raw.JWT_REFRESH_SECRET || crypto.randomBytes(48).toString('hex');

export const env = Object.freeze({
  nodeEnv: raw.NODE_ENV,
  isProduction,
  isTest: raw.NODE_ENV === 'test',
  port: raw.PORT,
  mongoUri: raw.MONGODB_URI,
  jwtAccessSecret,
  jwtRefreshSecret,
  jwtAccessExpiresIn: raw.JWT_ACCESS_EXPIRES_IN,
  jwtRefreshExpiresIn: raw.JWT_REFRESH_EXPIRES_IN,
  jwtAccessSecretIsEphemeral: !raw.JWT_ACCESS_SECRET,
  cookieSecure: raw.COOKIE_SECURE ?? isProduction,
  corsOrigins: raw.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean),
  rateLimitWindowMs: raw.RATE_LIMIT_WINDOW_MS,
  rateLimitMax: raw.RATE_LIMIT_MAX,
});
