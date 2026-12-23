import mongoose from 'mongoose';
import { DISMISSAL_TYPES } from '../constants/index.js';

const ballExtrasSchema = new mongoose.Schema(
  {
    wides: { type: Number, default: 0, min: 0 },
    noBalls: { type: Number, default: 0, min: 0 },
    byes: { type: Number, default: 0, min: 0 },
    legByes: { type: Number, default: 0, min: 0 },
    penalty: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const wicketSchema = new mongoose.Schema(
  {
    isWicket: { type: Boolean, default: false },
    dismissalType: {
      type: String,
      enum: [...Object.values(DISMISSAL_TYPES), null],
      default: null,
    },
    dismissedPlayerId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    fielderId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    creditedToBowler: {
      type: Boolean,
      default: false,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 200,
      default: null,
    },
  },
  { _id: false }
);

const ballEventSchema = new mongoose.Schema(
  {
    matchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
      required: true,
      index: true,
    },
    inningsId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Innings',
      required: true,
      index: true,
    },
    inningsNumber: {
      type: Number,
      enum: [1, 2],
      required: true,
    },
    sequence: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'sequence must be a positive integer',
      },
    },
    overNumber: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'overNumber must be a non-negative integer',
      },
    },
    ballInOver: {
      type: Number,
      required: true,
      min: 0,
      max: 6,
    },
    strikerId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    nonStrikerId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    bowlerId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    deliveryType: {
      type: String,
      enum: ['normal', 'wide', 'no_ball', 'bye', 'leg_bye', 'penalty'],
      default: 'normal',
      required: true,
    },
    batterRuns: {
      type: Number,
      default: 0,
      min: 0,
      max: 12,
      validate: {
        validator: Number.isInteger,
        message: 'batterRuns must be an integer',
      },
    },
    extras: {
      type: ballExtrasSchema,
      default: () => ({}),
    },
    totalRuns: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'totalRuns must be an integer',
      },
    },
    isLegalDelivery: {
      type: Boolean,
      required: true,
    },
    countsAsBallFaced: {
      type: Boolean,
      required: true,
    },
    isFreeHit: {
      type: Boolean,
      default: false,
    },
    wicket: {
      type: wicketSchema,
      default: () => ({ isWicket: false }),
    },
    commentary: {
      type: String,
      trim: true,
      maxlength: 400,
      default: '',
    },
    commentaryEdited: {
      type: Boolean,
      default: false,
    },
    idempotencyKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    isVoided: {
      type: Boolean,
      default: false,
      index: true,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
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

ballEventSchema.index({ inningsId: 1, sequence: 1 }, { unique: true });
ballEventSchema.index({ matchId: 1, idempotencyKey: 1 }, { unique: true });
ballEventSchema.index({ matchId: 1, inningsId: 1, isVoided: 1, sequence: 1 });

export const BallEvent = mongoose.models.BallEvent || mongoose.model('BallEvent', ballEventSchema);
