import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  DEFAULT_MATCH_RULES,
  MATCH_FORMAT,
  MATCH_STATUS,
} from '../constants/index.js';

function generatePublicId() {
  return crypto.randomBytes(5).toString('base64url').replace(/[_-]/g, '').slice(0, 8).toLowerCase();
}

const playerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Player name is required'],
      trim: true,
      minlength: [1, 'Player name cannot be empty'],
      maxlength: [60, 'Player name must not exceed 60 characters'],
    },
    isPlayingXI: {
      type: Boolean,
      default: true,
    },
    isCaptain: {
      type: Boolean,
      default: false,
    },
    isWicketKeeper: {
      type: Boolean,
      default: false,
    },
    battingOrder: {
      type: Number,
      min: 1,
      max: 20,
      default: null,
    },
  },
  { _id: true }
);

const teamSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      enum: ['teamA', 'teamB'],
      required: true,
    },
    name: {
      type: String,
      required: [true, 'Team name is required'],
      trim: true,
      minlength: [2, 'Team name must be at least 2 characters'],
      maxlength: [60, 'Team name must not exceed 60 characters'],
    },
    shortName: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: [6, 'Team short name must not exceed 6 characters'],
      default: '',
    },
    players: {
      type: [playerSchema],
      default: [],
    },
  },
  { _id: false }
);

const matchRulesSchema = new mongoose.Schema(
  {
    oneTipCatch: {
      type: Boolean,
      default: DEFAULT_MATCH_RULES.oneTipCatch,
    },
    freeHitOnNoBall: {
      type: Boolean,
      default: DEFAULT_MATCH_RULES.freeHitOnNoBall,
    },
    lastManBatting: {
      type: Boolean,
      default: DEFAULT_MATCH_RULES.lastManBatting,
    },
    powerplayOvers: {
      type: Number,
      min: 0,
      max: 50,
      default: DEFAULT_MATCH_RULES.powerplayOvers,
      validate: {
        validator: Number.isInteger,
        message: 'powerplayOvers must be a whole number',
      },
    },
    wideRuns: {
      type: Number,
      min: 0,
      max: 6,
      default: DEFAULT_MATCH_RULES.wideRuns,
    },
    noBallRuns: {
      type: Number,
      min: 0,
      max: 6,
      default: DEFAULT_MATCH_RULES.noBallRuns,
    },
    boundaryRuns: {
      type: Number,
      min: 1,
      max: 10,
      default: DEFAULT_MATCH_RULES.boundaryRuns,
    },
    sixRuns: {
      type: Number,
      min: 1,
      max: 12,
      default: DEFAULT_MATCH_RULES.sixRuns,
    },
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    publicId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      default: generatePublicId,
      minlength: 6,
      maxlength: 16,
    },
    name: {
      type: String,
      required: [true, 'Match name is required'],
      trim: true,
      minlength: [3, 'Match name must be at least 3 characters'],
      maxlength: [120, 'Match name must not exceed 120 characters'],
    },
    format: {
      type: String,
      enum: Object.values(MATCH_FORMAT),
      default: MATCH_FORMAT.TENNIS_BALL,
      required: true,
    },
    ground: {
      type: String,
      required: [true, 'Ground name is required'],
      trim: true,
      maxlength: [120, 'Ground name must not exceed 120 characters'],
    },
    matchDate: {
      type: Date,
      required: [true, 'Match date is required'],
      index: true,
    },
    oversPerInnings: {
      type: Number,
      required: [true, 'Overs per innings is required'],
      min: [1, 'Overs must be at least 1'],
      max: [50, 'Overs cannot exceed 50'],
      validate: {
        validator: Number.isInteger,
        message: 'Overs per innings must be a whole number',
      },
    },
    playersPerTeam: {
      type: Number,
      required: [true, 'Players per team is required'],
      min: [2, 'Minimum 2 players per team'],
      max: [15, 'Maximum 15 players per team'],
      default: 11,
      validate: {
        validator: Number.isInteger,
        message: 'Players per team must be a whole number',
      },
    },
    teams: {
      teamA: {
        type: teamSchema,
        required: true,
      },
      teamB: {
        type: teamSchema,
        required: true,
      },
    },
    toss: {
      winnerKey: {
        type: String,
        enum: ['teamA', 'teamB', null],
        default: null,
      },
      decision: {
        type: String,
        enum: ['bat', 'bowl', null],
        default: null,
      },
    },
    rules: {
      type: matchRulesSchema,
      default: () => ({ ...DEFAULT_MATCH_RULES }),
    },
    status: {
      type: String,
      enum: Object.values(MATCH_STATUS),
      default: MATCH_STATUS.UPCOMING,
      required: true,
      index: true,
    },
    currentInningsNumber: {
      type: Number,
      enum: [0, 1, 2],
      default: 0,
    },
    assignedScorer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    activeScorerSession: {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
      },
      sessionId: {
        type: String,
        default: null,
      },
      startedAt: {
        type: Date,
        default: null,
      },
      lastActiveAt: {
        type: Date,
        default: null,
      },
    },
    result: {
      winnerKey: {
        type: String,
        enum: ['teamA', 'teamB', 'tie', 'no_result', null],
        default: null,
      },
      marginType: {
        type: String,
        enum: ['runs', 'wickets', 'tie', 'no_result', 'abandoned', null],
        default: null,
      },
      marginValue: {
        type: Number,
        min: 0,
        default: null,
      },
      summary: {
        type: String,
        default: null,
        maxlength: 200,
      },
      completedAt: {
        type: Date,
        default: null,
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

matchSchema.index({ status: 1, matchDate: -1 });
matchSchema.index({ assignedScorer: 1, status: 1 });
matchSchema.index({ createdBy: 1, createdAt: -1 });

export const Match = mongoose.models.Match || mongoose.model('Match', matchSchema);
