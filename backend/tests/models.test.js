import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {
  BallEvent,
  Innings,
  Match,
  MatchCorrection,
  MatchState,
  User,
} from '../src/models/index.js';

const oid = () => new mongoose.Types.ObjectId();

async function getValidationError(doc) {
  try {
    await doc.validate();
    return null;
  } catch (err) {
    return err;
  }
}

describe('Mongoose Database Models', () => {
  it('User validates fields, hashes passwords, and strips secrets in JSON', async () => {
    const hash = await User.hashPassword('StrongPass!23');
    const user = new User({
      name: 'Arjun Patel',
      email: 'ARJUN@example.com',
      passwordHash: hash,
      role: 'scorer',
      refreshTokenHash: 'abcdef1234',
    });

    assert.equal(await getValidationError(user), null);
    assert.equal(user.email, 'arjun@example.com');
    assert.equal(await user.comparePassword('StrongPass!23'), true);
    assert.equal(await user.comparePassword('wrong'), false);

    const json = user.toJSON();
    assert.equal(json.passwordHash, undefined);
    assert.equal(json.refreshTokenHash, undefined);
    assert.equal(json.__v, undefined);
    assert.equal(typeof json.id, 'string');

    const badEmail = new User({ name: 'Bad', email: 'not-an-email', passwordHash: hash });
    assert.ok((await getValidationError(badEmail))?.errors?.email);
  });

  it('Match generates unique publicId and enforces integer overs & players', async () => {
    const match = new Match({
      name: 'Sunday Morning Friendly',
      ground: 'Sector 14 Turf',
      matchDate: new Date('2026-12-27T07:00:00Z'),
      oversPerInnings: 10,
      playersPerTeam: 11,
      teams: {
        teamA: { key: 'teamA', name: 'Green XI', shortName: 'GRN', players: [] },
        teamB: { key: 'teamB', name: 'Ridge CC', shortName: 'RDG', players: [] },
      },
      createdBy: oid(),
    });

    assert.equal(await getValidationError(match), null);
    assert.ok(match.publicId && match.publicId.length >= 6);
    assert.equal(match.rules.freeHitOnNoBall, true);
    assert.equal(match.rules.oneTipCatch, false);

    const decimalOvers = new Match({
      name: 'Invalid Match',
      ground: 'Park',
      matchDate: new Date(),
      oversPerInnings: 10.5,
      playersPerTeam: 11,
      teams: {
        teamA: { key: 'teamA', name: 'Team A' },
        teamB: { key: 'teamB', name: 'Team B' },
      },
      createdBy: oid(),
    });
    assert.ok((await getValidationError(decimalOvers))?.errors?.oversPerInnings);
  });

  it('Innings enforces integer legalBalls (never decimal overs) and unique compound index', async () => {
    const innings = new Innings({
      matchId: oid(),
      inningsNumber: 1,
      battingTeamKey: 'teamA',
      bowlingTeamKey: 'teamB',
      runs: 42,
      wickets: 2,
      legalBalls: 19,
    });
    assert.equal(await getValidationError(innings), null);

    const decimalBalls = new Innings({
      matchId: oid(),
      inningsNumber: 1,
      battingTeamKey: 'teamA',
      bowlingTeamKey: 'teamB',
      legalBalls: 3.1,
    });
    assert.ok((await getValidationError(decimalBalls))?.errors?.legalBalls);

    const indexes = Innings.schema.indexes();
    assert.ok(
      indexes.some(
        ([fields, opts]) => fields.matchId === 1 && fields.inningsNumber === 1 && opts?.unique
      )
    );
  });

  it('BallEvent enforces required idempotencyKey and unique sequence/idempotency indexes', async () => {
    const event = new BallEvent({
      matchId: oid(),
      inningsId: oid(),
      inningsNumber: 1,
      sequence: 1,
      overNumber: 0,
      ballInOver: 1,
      strikerId: oid(),
      nonStrikerId: oid(),
      bowlerId: oid(),
      deliveryType: 'normal',
      batterRuns: 4,
      totalRuns: 4,
      isLegalDelivery: true,
      countsAsBallFaced: true,
      idempotencyKey: 'ball-uuid-1',
      recordedBy: oid(),
    });
    assert.equal(await getValidationError(event), null);

    const missingKey = new BallEvent({ ...event.toObject(), idempotencyKey: undefined });
    assert.ok((await getValidationError(missingKey))?.errors?.idempotencyKey);

    const indexes = BallEvent.schema.indexes();
    assert.ok(
      indexes.some(
        ([fields, opts]) => fields.inningsId === 1 && fields.sequence === 1 && opts?.unique
      )
    );
    assert.ok(
      indexes.some(
        ([fields, opts]) =>
          fields.matchId === 1 && fields.idempotencyKey === 1 && opts?.unique
      )
    );
  });

  it('MatchState and MatchCorrection validate required audit and snapshot fields', async () => {
    const state = new MatchState({
      matchId: oid(),
      publicId: 'abc12345',
      status: 'live',
      currentInningsNumber: 1,
    });
    assert.equal(await getValidationError(state), null);

    const correction = new MatchCorrection({
      matchId: oid(),
      action: 'undo',
      reason: 'Scorer tapped 4 instead of 1',
      performedBy: oid(),
    });
    assert.equal(await getValidationError(correction), null);

    const missingReason = new MatchCorrection({
      matchId: oid(),
      action: 'undo',
      performedBy: oid(),
    });
    assert.ok((await getValidationError(missingReason))?.errors?.reason);
  });
});
