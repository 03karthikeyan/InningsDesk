import { z } from 'zod';
import { USER_ROLES } from '../constants/index.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Valid email address is required'),
  password: z.string().min(1, 'Password is required').max(128),
});

export const refreshSchema = z
  .object({
    refreshToken: z.string().trim().min(10).optional(),
  })
  .optional()
  .default({});

export const createScorerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().toLowerCase().email('Valid email address is required'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must not exceed 128 characters'),
  role: z.enum([USER_ROLES.SCORER, USER_ROLES.ADMIN]).optional().default(USER_ROLES.SCORER),
});

export const scorerIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, 'Invalid user ID format'),
});

export const updateScorerSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    isActive: z.boolean().optional(),
    password: z.string().min(8).max(128).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });
