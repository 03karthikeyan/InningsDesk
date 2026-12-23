import { z } from 'zod';
import {
  MATCH_FORMAT,
  MATCH_STATUS,
} from '../constants/index.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const objectIdSchema = z.string().regex(objectIdRegex, 'Invalid ID format');

const playerInputSchema = z.object({
  name: z.string().trim().min(1, 'Player name is required').max(60),
  isPlayingXI: z.boolean().optional().default(true),
  isCaptain: z.boolean().optional().default(false),
  isWicketKeeper: z.boolean().optional().default(false),
  battingOrder: z.number().int().min(1).max(20).nullable().optional().default(null),
});

const teamInputSchema = z.object({
  name: z.string().trim().min(2, 'Team name must be at least 2 characters').max(60),
  shortName: z.string().trim().toUpperCase().max(6).optional(),
  players: z.array(playerInputSchema).max(25).optional().default([]),
});

export const tossSchema = z.object({
  winnerKey: z.enum(['teamA', 'teamB']),
  decision: z.enum(['bat', 'bowl']),
});

export const rulesSchema = z.object({
  oneTipCatch: z.boolean().optional(),
  freeHitOnNoBall: z.boolean().optional(),
  lastManBatting: z.boolean().optional(),
  powerplayOvers: z.number().int().min(0).max(50).optional(),
  wideRuns: z.number().int().min(0).max(6).optional(),
  noBallRuns: z.number().int().min(0).max(6).optional(),
  boundaryRuns: z.number().int().min(1).max(10).optional(),
  sixRuns: z.number().int().min(1).max(12).optional(),
});

export const matchIdParamSchema = z.object({
  id: objectIdSchema,
});

export const playerParamSchema = z.object({
  id: objectIdSchema,
  playerId: objectIdSchema,
});

export const createMatchSchema = z
  .object({
    name: z.string().trim().min(3, 'Match name must be at least 3 characters').max(120),
    ground: z.string().trim().min(2, 'Ground name is required').max(120),
    matchDate: z.coerce.date({ invalid_type_error: 'Valid match date is required' }),
    format: z.enum(Object.values(MATCH_FORMAT)).optional().default(MATCH_FORMAT.TENNIS_BALL),
    oversPerInnings: z.number().int().min(1).max(50),
    playersPerTeam: z.number().int().min(2).max(15).optional().default(11),
    teamA: teamInputSchema,
    teamB: teamInputSchema,
    toss: tossSchema.nullable().optional().default(null),
    rules: rulesSchema.optional(),
    assignedScorer: objectIdSchema.nullable().optional().default(null),
  })
  .superRefine((data, ctx) => {
    if (data.teamA.name.toLowerCase() === data.teamB.name.toLowerCase()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['teamB', 'name'],
        message: 'Team A and Team B must have different names',
      });
    }

    if ((data.rules?.powerplayOvers ?? 0) > data.oversPerInnings) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rules', 'powerplayOvers'],
        message: `Powerplay overs (${data.rules.powerplayOvers}) cannot exceed overs per innings (${data.oversPerInnings})`,
      });
    }

    for (const key of ['teamA', 'teamB']) {
      const players = data[key].players || [];
      const xiCount = players.filter((p) => p.isPlayingXI).length;
      if (xiCount > data.playersPerTeam) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key, 'players'],
          message: `Playing XI count (${xiCount}) exceeds playersPerTeam (${data.playersPerTeam})`,
        });
      }
      if (players.filter((p) => p.isCaptain).length > 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key, 'players'],
          message: 'Only one captain is allowed per team',
        });
      }
      if (players.filter((p) => p.isWicketKeeper).length > 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key, 'players'],
          message: 'Only one wicketkeeper is allowed per team',
        });
      }
    }
  });

export const updateMatchSchema = z
  .object({
    name: z.string().trim().min(3).max(120).optional(),
    ground: z.string().trim().min(2).max(120).optional(),
    matchDate: z.coerce.date().optional(),
    oversPerInnings: z.number().int().min(1).max(50).optional(),
    playersPerTeam: z.number().int().min(2).max(15).optional(),
    teamA: z
      .object({
        name: z.string().trim().min(2).max(60).optional(),
        shortName: z.string().trim().toUpperCase().max(6).optional(),
      })
      .optional(),
    teamB: z
      .object({
        name: z.string().trim().min(2).max(60).optional(),
        shortName: z.string().trim().toUpperCase().max(6).optional(),
      })
      .optional(),
    toss: tossSchema.nullable().optional(),
    rules: rulesSchema.optional(),
    assignedScorer: objectIdSchema.nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const listMatchesQuerySchema = z.object({
  status: z.enum(Object.values(MATCH_STATUS)).optional(),
  search: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const startMatchSchema = z
  .object({
    toss: tossSchema.optional(),
  })
  .optional()
  .default({});

export const endMatchSchema = z
  .object({
    abandoned: z.boolean().optional().default(false),
    winnerKey: z.enum(['teamA', 'teamB', 'tie', 'no_result']).nullable().optional(),
    marginType: z.enum(['runs', 'wickets', 'tie', 'no_result', 'abandoned']).nullable().optional(),
    marginValue: z.number().int().min(0).nullable().optional(),
    summary: z.string().trim().max(200).nullable().optional(),
  })
  .optional()
  .default({});

export const addPlayerSchema = z.object({
  teamKey: z.enum(['teamA', 'teamB']),
  name: z.string().trim().min(1, 'Player name is required').max(60),
  isPlayingXI: z.boolean().optional().default(true),
  isCaptain: z.boolean().optional().default(false),
  isWicketKeeper: z.boolean().optional().default(false),
  battingOrder: z.number().int().min(1).max(20).nullable().optional().default(null),
});

export const updatePlayerSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    isPlayingXI: z.boolean().optional(),
    isCaptain: z.boolean().optional(),
    isWicketKeeper: z.boolean().optional(),
    battingOrder: z.number().int().min(1).max(20).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for player update',
  });
