import mongoose from 'mongoose';
import { MATCH_STATUS } from '../constants/index.js';

const matchStateSchema = new mongoose.Schema(
  {
    matchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
      required: true,
      unique: true,
    },
    publicId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    status: {
      type: String,
      enum: Object.values(MATCH_STATUS),
      default: MATCH_STATUS.UPCOMING,
      required: true,
    },
    currentInningsNumber: {
      type: Number,
      enum: [0, 1, 2],
      default: 0,
    },
    activeInningsId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Innings',
      default: null,
    },
    battingTeamKey: {
      type: String,
      enum: ['teamA', 'teamB', null],
      default: null,
    },
    bowlingTeamKey: {
      type: String,
      enum: ['teamA', 'teamB', null],
      default: null,
    },
    score: {
      runs: { type: Number, default: 0, min: 0 },
      wickets: { type: Number, default: 0, min: 0 },
      legalBalls: { type: Number, default: 0, min: 0 },
      oversDisplay: { type: String, default: '0.0' },
      runRate: { type: Number, default: 0, min: 0 },
    },
    target: { type: Number, default: null, min: 1 },
    requiredRunRate: { type: Number, default: null, min: 0 },
    runsRequired: { type: Number, default: null, min: 0 },
    ballsRemaining: { type: Number, default: null, min: 0 },
    striker: { type: mongoose.Schema.Types.Mixed, default: null },
    nonStriker: { type: mongoose.Schema.Types.Mixed, default: null },
    currentBowler: { type: mongoose.Schema.Types.Mixed, default: null },
    recentBalls: { type: [mongoose.Schema.Types.Mixed], default: [] },
    freeHitActive: { type: Boolean, default: false },
    powerplayOvers: { type: Number, default: 0, min: 0 },
    isPowerplay: { type: Boolean, default: false },
    needsNextBatter: { type: Boolean, default: false },
    needsNextBowler: { type: Boolean, default: false },
    inningsSummaries: { type: [mongoose.Schema.Types.Mixed], default: [] },
    result: { type: mongoose.Schema.Types.Mixed, default: null },
    eventVersion: { type: Number, default: 0, min: 0 },
    lastSequence: { type: Number, default: 0, min: 0 },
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

export const MatchState =
  mongoose.models.MatchState || mongoose.model('MatchState', matchStateSchema);
