import { z } from 'zod';
import { DISMISSAL_TYPES } from '../constants/index.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const objectIdSchema = z.string().regex(objectIdRegex, 'Invalid ID format');
const playerNameSchema = z.string().trim().min(1, 'Player name cannot be empty').max(60);

export const startInningsSchema = z
  .object({
    strikerId: objectIdSchema.optional(),
    strikerName: playerNameSchema.optional(),
    nonStrikerId: objectIdSchema.optional(),
    nonStrikerName: playerNameSchema.optional(),
    bowlerId: objectIdSchema.optional(),
    bowlerName: playerNameSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.strikerId && !data.strikerName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['strikerName'],
        message: 'Striker name or selection is required',
      });
    }
    if (!data.nonStrikerId && !data.nonStrikerName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['nonStrikerName'],
        message: 'Non-striker name or selection is required',
      });
    }
    if (!data.bowlerId && !data.bowlerName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['bowlerName'],
        message: 'Bowler name or selection is required',
      });
    }
    if (data.strikerId && data.nonStrikerId && data.strikerId === data.nonStrikerId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['nonStrikerId'],
        message: 'Striker and non-striker must be different players',
      });
    }
    if (
      data.strikerName &&
      data.nonStrikerName &&
      data.strikerName.toLowerCase() === data.nonStrikerName.toLowerCase()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['nonStrikerName'],
        message: 'Striker and non-striker must be different players',
      });
    }
  });

const wicketSchema = z.object({
  isWicket: z.boolean(),
  dismissalType: z.enum(Object.values(DISMISSAL_TYPES)).optional(),
  dismissedPlayerId: objectIdSchema.optional(),
  fielderId: objectIdSchema.nullable().optional(),
  fielderName: z.string().trim().max(60).nullable().optional(),
  description: z.string().trim().max(200).nullable().optional(),
});

export const recordBallSchema = z.object({
  deliveryType: z
    .enum(['normal', 'wide', 'no_ball', 'bye', 'leg_bye', 'penalty'])
    .default('normal'),
  runs: z.number().int().min(0).max(12).optional().default(0),
  extraRuns: z.number().int().min(0).max(12).optional().default(0),
  noBallSubType: z.enum(['bat', 'bye', 'leg_bye']).optional().default('bat'),
  wicket: wicketSchema.optional(),
  nextBatterId: objectIdSchema.nullable().optional(),
  nextBatterName: z.string().trim().max(60).nullable().optional(),
  commentary: z.string().trim().max(400).optional(),
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
});

export const undoSchema = z
  .object({
    reason: z.string().trim().min(2).max(300).optional().default('Undo last delivery'),
  })
  .optional()
  .default({});

export const correctBallSchema = z.object({
  ballEventId: objectIdSchema.optional(),
  deliveryType: z
    .enum(['normal', 'wide', 'no_ball', 'bye', 'leg_bye', 'penalty'])
    .default('normal'),
  runs: z.number().int().min(0).max(12).optional().default(0),
  extraRuns: z.number().int().min(0).max(12).optional().default(0),
  noBallSubType: z.enum(['bat', 'bye', 'leg_bye']).optional().default('bat'),
  wicket: wicketSchema.optional(),
  commentary: z.string().trim().max(400).optional(),
  reason: z.string().trim().min(3, 'Correction reason is required').max(300),
});

export const changeBowlerSchema = z
  .object({
    bowlerId: objectIdSchema.optional(),
    bowlerName: playerNameSchema.optional(),
  })
  .refine((data) => Boolean(data.bowlerId || data.bowlerName), {
    message: 'Bowler name or selection is required',
  });

export const changeStrikerSchema = z
  .object({
    strikerId: objectIdSchema.optional(),
    nonStrikerId: objectIdSchema.optional(),
  })
  .optional()
  .default({});

export const selectBatterSchema = z
  .object({
    batterId: objectIdSchema.optional(),
    batterName: playerNameSchema.optional(),
    position: z.enum(['striker', 'non_striker']).optional(),
  })
  .refine((data) => Boolean(data.batterId || data.batterName), {
    message: 'Batter name or selection is required',
  });

export const endInningsSchema = z
  .object({
    reason: z
      .enum(['declared', 'forfeited', 'manual', 'all_out', 'overs_completed', 'target_reached'])
      .optional()
      .default('manual'),
  })
  .optional()
  .default({});

export const editCommentaryParamSchema = z.object({
  id: objectIdSchema,
  ballId: objectIdSchema,
});

export const editCommentarySchema = z.object({
  commentary: z.string().trim().min(1, 'Commentary cannot be empty').max(400),
  reason: z.string().trim().max(300).optional().default('Manual commentary edit'),
});
