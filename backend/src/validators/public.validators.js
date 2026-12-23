import { z } from 'zod';
import { MATCH_STATUS } from '../constants/index.js';

export const publicIdParamSchema = z.object({
  publicId: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]{4,20}$/, 'Invalid public match ID'),
});

export const publicMatchesQuerySchema = z.object({
  status: z.enum(Object.values(MATCH_STATUS)).optional(),
  search: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const commentaryQuerySchema = z.object({
  inningsNumber: z.coerce.number().int().min(1).max(2).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
