import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {
  calculateEconomy,
  calculateMatchResult,
  calculateRunRate,
  calculateStrikeRate,
  computeDeliveryMetrics,
  determineFirstBattingTeam,
  formatOvers,
  replayInnings,
} from '../src/engine/index.js';

const oid = () => new mongoose.Types.ObjectId();

function buildSampleMatch(rules = {}) {
  const pA = [oid(), oid(), oid()].map((id, i) => ({
    _id: id,
    name: `Batter ${i + 1}`,
    isPlayingXI: true,
  }));
  const pB = [oid(), oid(), oid()].map((id, i) => ({
    _id: id,
    name: `Bowler ${i + 1}`,
    isPlayingXI: true,
  }));

  return {
    _id: oid(),
    oversPerInnings: 2,
    playersPerTeam: 3,
    rules: {
      oneTipCatch: false,
      freeHitOnNoBall: true,
      lastManBatting: false,
      wideRuns: 1,
      noBallRuns: 1,
      boundaryRuns: 4,
      sixRuns: 6,
      ...rules,
    },
    teams: {
      teamA: { key: 'teamA', name: 'Green XI', shortName: 'GX', players: pA },
      teamB: { key: 'teamB', name: 'Ridge CC', shortName: 'RC', players: pB },
    },
    pA,
    pB,
  };
}

describe('Cricket Scoring Engine – Pure Unit Tests', () => {
  it('formats integer legal balls into exact overs notation and rates', () => {
    assert.equal(formatOvers(0), '0.0');
    assert.equal(formatOvers(5), '0.5');
    assert.equal(formatOvers(6), '1.0');
    assert.equal(formatOvers(11), '1.5');
    assert.equal(formatOvers(120), '20.0');
    assert.equal(calculateRunRate(18, 12), 9);
    assert.equal(calculateStrikeRate(15, 10), 150);
    assert.equal(calculateEconomy(9, 12), 4.5);
  });

  it('determines first batting team from toss winner and decision', () => {
    assert.equal(determineFirstBattingTeam({ winnerKey: 'teamA', decision: 'bat' }), 'teamA');
    assert.equal(determineFirstBattingTeam({ winnerKey: 'teamA', decision: 'bowl' }), 'teamB');
    assert.equal(determineFirstBattingTeam({ winnerKey: 'teamB', decision: 'bowl' }), 'teamA');
  });

  it('correctly separates wides, no-balls, byes, leg-byes, and penalty deliveries', () => {
    const wide = computeDeliveryMetrics({ deliveryType: 'wide', extraRuns: 1 });
    assert.equal(wide.isLegalDelivery, false);
    assert.equal(wide.countsAsBallFaced, false);
    assert.equal(wide.extras.wides, 2);
    assert.equal(wide.batterRuns, 0);
    assert.equal(wide.bowlerRunsConceded, 2);
    assert.equal(wide.shouldRotateStrikeForRuns, true);

    const noBallBat = computeDeliveryMetrics({ deliveryType: 'no_ball', runs: 4 });
    assert.equal(noBallBat.isLegalDelivery, false);
    assert.equal(noBallBat.countsAsBallFaced, true);
    assert.equal(noBallBat.batterRuns, 4);
    assert.equal(noBallBat.extras.noBalls, 1);
    assert.equal(noBallBat.totalRuns, 5);
    assert.equal(noBallBat.bowlerRunsConceded, 5);
    assert.equal(noBallBat.nextFreeHitActive, true);

    const noBallBye = computeDeliveryMetrics({
      deliveryType: 'no_ball',
      noBallSubType: 'bye',
      runs: 2,
    });
    assert.equal(noBallBye.batterRuns, 0);
    assert.equal(noBallBye.extras.byes, 2);
    assert.equal(noBallBye.extras.noBalls, 1);
    assert.equal(noBallBye.totalRuns, 3);
    assert.equal(noBallBye.bowlerRunsConceded, 1);

    const legBye = computeDeliveryMetrics({ deliveryType: 'leg_bye', runs: 1 });
    assert.equal(legBye.isLegalDelivery, true);
    assert.equal(legBye.countsAsBallFaced, true);
    assert.equal(legBye.batterRuns, 0);
    assert.equal(legBye.extras.legByes, 1);
    assert.equal(legBye.bowlerRunsConceded, 0);
    assert.equal(legBye.shouldRotateStrikeForRuns, true);

    const penalty = computeDeliveryMetrics({ deliveryType: 'penalty', runs: 5 });
    assert.equal(penalty.isLegalDelivery, false);
    assert.equal(penalty.countsAsBallFaced, false);
    assert.equal(penalty.extras.penalty, 5);
    assert.equal(penalty.bowlerRunsConceded, 0);
  });

  it('enforces free-hit and wide dismissal restrictions and bowler credit', () => {
    // Caught on free hit rejected
    assert.throws(
      () =>
        computeDeliveryMetrics(
          { deliveryType: 'normal', wicket: { isWicket: true, dismissalType: 'caught' } },
          {},
          true
        ),
      (err) => err.code === 'INVALID_FREE_HIT_DISMISSAL'
    );

    // Run out on free hit allowed and NOT credited to bowler
    const fhRunOut = computeDeliveryMetrics(
      { deliveryType: 'normal', wicket: { isWicket: true, dismissalType: 'run_out' } },
      {},
      true
    );
    assert.equal(fhRunOut.wicket.isWicket, true);
    assert.equal(fhRunOut.wicket.creditedToBowler, false);
    assert.equal(fhRunOut.nextFreeHitActive, false);

    // Wide on free hit preserves free hit
    const fhWide = computeDeliveryMetrics({ deliveryType: 'wide' }, {}, true);
    assert.equal(fhWide.nextFreeHitActive, true);

    // LBW off wide rejected, stumped allowed and credited to bowler
    assert.throws(
      () =>
        computeDeliveryMetrics({
          deliveryType: 'wide',
          wicket: { isWicket: true, dismissalType: 'lbw' },
        }),
      (err) => err.code === 'INVALID_WIDE_DISMISSAL'
    );
    const wideStumped = computeDeliveryMetrics({
      deliveryType: 'wide',
      wicket: { isWicket: true, dismissalType: 'stumped' },
    });
    assert.equal(wideStumped.wicket.creditedToBowler, true);
  });

  it('calculates maiden overs even with byes/leg-byes, but not with wides', () => {
    const match = buildSampleMatch();
    const [b1, b2] = match.pA;
    const [bowl1] = match.pB;

    const innings = {
      inningsNumber: 1,
      battingTeamKey: 'teamA',
      bowlingTeamKey: 'teamB',
      openingStrikerId: b1._id,
      openingNonStrikerId: b2._id,
      openingBowlerId: bowl1._id,
    };

    const events = [0, 0, 0, 0, 0, 1].map((r, idx) => ({
      _id: oid(),
      sequence: idx + 1,
      overNumber: 0,
      ballInOver: idx + 1,
      strikerId: b1._id,
      nonStrikerId: b2._id,
      bowlerId: bowl1._id,
      deliveryType: idx === 5 ? 'bye' : 'normal',
      batterRuns: 0,
      extras: { wides: 0, noBalls: 0, byes: idx === 5 ? 1 : 0, legByes: 0, penalty: 0 },
      totalRuns: r,
      isLegalDelivery: true,
      countsAsBallFaced: true,
      wicket: { isWicket: false },
      timestamp: new Date(),
    }));

    const replay = replayInnings({ match, innings, ballEvents: events });
    assert.equal(replay.score.runs, 1);
    assert.equal(replay.score.legalBalls, 6);
    assert.equal(replay.score.oversDisplay, '1.0');
    assert.equal(replay.bowlingCard[0].maidens, 1);
    assert.equal(replay.bowlingCard[0].runsConceded, 0);
    assert.equal(replay.commentaryFeed[5].isMaidenOver, true);
  });

  it('supports lastManBatting rule, manual commentary preservation, and match result calculation', () => {
    const normalMatch = buildSampleMatch({ lastManBatting: false });
    const lastManMatch = buildSampleMatch({ lastManBatting: true });

    const innNormal = {
      inningsNumber: 1,
      battingTeamKey: 'teamA',
      bowlingTeamKey: 'teamB',
      openingStrikerId: normalMatch.pA[0]._id,
      openingNonStrikerId: normalMatch.pA[1]._id,
      openingBowlerId: normalMatch.pB[0]._id,
    };
    const rNormal = replayInnings({ match: normalMatch, innings: innNormal, ballEvents: [] });
    assert.equal(rNormal.maxWickets, 2);

    const innLastMan = {
      inningsNumber: 1,
      battingTeamKey: 'teamA',
      bowlingTeamKey: 'teamB',
      openingStrikerId: lastManMatch.pA[0]._id,
      openingNonStrikerId: lastManMatch.pA[1]._id,
      openingBowlerId: lastManMatch.pB[0]._id,
    };
    const rLastMan = replayInnings({ match: lastManMatch, innings: innLastMan, ballEvents: [] });
    assert.equal(rLastMan.maxWickets, 3);

    // Manual commentary stays intact during replay
    const customEvent = {
      _id: oid(),
      sequence: 1,
      overNumber: 0,
      ballInOver: 1,
      strikerId: normalMatch.pA[0]._id,
      nonStrikerId: normalMatch.pA[1]._id,
      bowlerId: normalMatch.pB[0]._id,
      deliveryType: 'normal',
      batterRuns: 6,
      extras: {},
      totalRuns: 6,
      isLegalDelivery: true,
      countsAsBallFaced: true,
      wicket: { isWicket: false },
      commentary: 'Launched over the clubhouse roof!',
      commentaryEdited: true,
      timestamp: new Date(),
    };
    const editedReplay = replayInnings({
      match: normalMatch,
      innings: innNormal,
      ballEvents: [customEvent],
    });
    assert.equal(editedReplay.commentaryFeed[0].commentary, 'Launched over the clubhouse roof!');
    assert.equal(editedReplay.battingCard[0].sixes, 1);

    // Result calculation
    const winByRuns = calculateMatchResult({
      teamA: normalMatch.teams.teamA,
      teamB: normalMatch.teams.teamB,
      innings1: { battingTeamKey: 'teamA', runs: 45, wickets: 1 },
      innings2: { battingTeamKey: 'teamB', runs: 40, wickets: 2 },
      maxWicketsTeam2: 2,
    });
    assert.equal(winByRuns.winnerKey, 'teamA');
    assert.equal(winByRuns.summary, 'Green XI won by 5 runs');

    const winByWkts = calculateMatchResult({
      teamA: normalMatch.teams.teamA,
      teamB: normalMatch.teams.teamB,
      innings1: { battingTeamKey: 'teamA', runs: 40, wickets: 2 },
      innings2: { battingTeamKey: 'teamB', runs: 42, wickets: 1 },
      maxWicketsTeam2: 2,
    });
    assert.equal(winByWkts.winnerKey, 'teamB');
    assert.equal(winByWkts.summary, 'Ridge CC won by 1 wicket');

    const tied = calculateMatchResult({
      teamA: normalMatch.teams.teamA,
      teamB: normalMatch.teams.teamB,
      innings1: { battingTeamKey: 'teamA', runs: 40, wickets: 2 },
      innings2: { battingTeamKey: 'teamB', runs: 40, wickets: 2 },
      maxWicketsTeam2: 2,
    });
    assert.equal(tied.winnerKey, 'tie');
    assert.equal(tied.summary, 'Match tied');
  });
});
