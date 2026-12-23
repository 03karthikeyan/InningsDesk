import mongoose from 'mongoose';
import { INNINGS_STATUS } from '../constants/index.js';

const extrasSchema = new mongoose.Schema(
  {
    wides: { type: Number, default: 0, min: 0 },
    noBalls: { type: Number, default: 0, min: 0 },
    byes: { type: Number, default: 0, min: 0 },
    legByes: { type: Number, default: 0, min: 0 },
    penalty: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const inningsSchema = new mongoose.Schema(
  {
    matchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
      required: true,
      index: true,
    },
    inningsNumber: {
      type: Number,
      enum: [1, 2],
      required: true,
    },
    battingTeamKey: {
      type: String,
      enum: ['teamA', 'teamB'],
      required: true,
    },
    bowlingTeamKey: {
      type: String,
      enum: ['teamA', 'teamB'],
      required: true,
    },
    runs: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Runs must be an integer',
      },
    },
    wickets: {
      type: Number,
      default: 0,
      min: 0,
      max: 15,
      validate: {
        validator: Number.isInteger,
        message: 'Wickets must be an integer',
      },
    },
    legalBalls: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'legalBalls must be an integer (never decimal overs)',
      },
    },
    target: {
      type: Number,
      default: null,
      min: 1,
    },
    extras: {
      type: extrasSchema,
      default: () => ({}),
    },
    status: {
      type: String,
      enum: Object.values(INNINGS_STATUS),
      default: INNINGS_STATUS.NOT_STARTED,
      required: true,
    },
    endReason: {
      type: String,
      enum: ['all_out', 'overs_completed', 'target_reached', 'declared', 'forfeited', 'manual', null],
      default: null,
    },
    openingStrikerId: { type: mongoose.Schema.Types.ObjectId, default: null },
    openingNonStrikerId: { type: mongoose.Schema.Types.ObjectId, default: null },
    openingBowlerId: { type: mongoose.Schema.Types.ObjectId, default: null },
    currentStrikerId: { type: mongoose.Schema.Types.ObjectId, default: null },
    currentNonStrikerId: { type: mongoose.Schema.Types.ObjectId, default: null },
    currentBowlerId: { type: mongoose.Schema.Types.ObjectId, default: null },
    needsNextBatter: { type: Boolean, default: false },
    needsNextBowler: { type: Boolean, default: false },
    startedAt: {
      type: Date,
      default: null,
    },
    endedAt: {
      type: Date,
      default: null,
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

inningsSchema.index({ matchId: 1, inningsNumber: 1 }, { unique: true });

export const Innings = mongoose.models.Innings || mongoose.model('Innings', inningsSchema);
