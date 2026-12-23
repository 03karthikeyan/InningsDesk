import mongoose from 'mongoose';

const matchCorrectionSchema = new mongoose.Schema(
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
      default: null,
    },
    action: {
      type: String,
      enum: ['undo', 'correct', 'commentary_edit', 'manual_adjustment'],
      required: true,
    },
    targetBallEventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BallEvent',
      default: null,
    },
    targetSequence: {
      type: Number,
      default: null,
      min: 1,
    },
    reason: {
      type: String,
      required: [true, 'Correction reason is required'],
      trim: true,
      maxlength: 300,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    previousSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    newSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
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

matchCorrectionSchema.index({ matchId: 1, createdAt: -1 });

export const MatchCorrection =
  mongoose.models.MatchCorrection || mongoose.model('MatchCorrection', matchCorrectionSchema);
