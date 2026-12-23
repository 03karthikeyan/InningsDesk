import { describe, it, before, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

let app;
let Match;
let Innings;
let BallEvent;
let MatchState;

const matches = new Map();
const inningsList = [];
const balls = [];
const states = new Map();
const orig = {};

function makeQuery(result) {
  const q = {
    sort: () => q,
    limit: () => q,
    skip: () => q,
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return q;
}

before(async () => {
  process.env.NODE_ENV = 'test';
  const [{ createApp }, models] = await Promise.all([
    import('../src/app.js'),
    import('../src/models/index.js'),
  ]);
  app = createApp();
  Match = models.Match;
  Innings = models.Innings;
  BallEvent = models.BallEvent;
  MatchState = models.MatchState;
});

beforeEach(() => {
  matches.clear();
  inningsList.length = 0;
  balls.length = 0;
  states.clear();

  orig.mFind = Match.find;
  orig.mFindOne = Match.findOne;
  orig.iFind = Innings.find;
  orig.bFind = BallEvent.find;
  orig.sFind = MatchState.find;
  orig.sFindOne = MatchState.findOne;

  Match.find = (filter = {}) => {
    const res = [...matches.values()].filter((m) => !filter.status || m.status === filter.status);
    return makeQuery(res);
  };
  Match.findOne = (filter = {}) => {
    const res = [...matches.values()].find((m) => m.publicId === filter.publicId) || null;
    return makeQuery(res);
  };
  Innings.find = (filter = {}) =>
    makeQuery(inningsList.filter((i) => i.matchId.toString() === filter.matchId.toString()));
  BallEvent.find = (filter = {}) =>
    makeQuery(
      balls.filter(
        (b) =>
          b.matchId.toString() === filter.matchId.toString() &&
          (filter.isVoided === undefined || b.isVoided === filter.isVoided)
      )
    );
  MatchState.find = () => makeQuery([...states.values()]);
  MatchState.findOne = (filter = {}) => makeQuery(states.get(filter.matchId?.toString()) || null);
});

afterEach(() => {
  Match.find = orig.mFind;
  Match.findOne = orig.mFindOne;
  Innings.find = orig.iFind;
  BallEvent.find = orig.bFind;
  MatchState.find = orig.sFind;
  MatchState.findOne = orig.sFindOne;
});

describe('Public Scorecard API', () => {
  it('serves live matches, scorecards, and commentary without auth and strips private fields', async () => {
    const match = new Match({
      publicId: 'sunmatch1',
      name: 'Sunday Showdown',
      ground: 'Central Turf',
      matchDate: new Date('2026-12-27T07:00:00Z'),
      oversPerInnings: 6,
      playersPerTeam: 2,
      status: 'live',
      assignedScorer: new mongoose.Types.ObjectId(),
      createdBy: new mongoose.Types.ObjectId(),
      activeScorerSession: {
        userId: new mongoose.Types.ObjectId(),
        sessionId: 'secret-session-123',
      },
      teams: {
        teamA: {
          key: 'teamA',
          name: 'Green XI',
          shortName: 'GX',
          players: [
            { name: 'Rohan', isPlayingXI: true },
            { name: 'Karan', isPlayingXI: true },
          ],
        },
        teamB: {
          key: 'teamB',
          name: 'Ridge CC',
          shortName: 'RC',
          players: [
            { name: 'Vikram', isPlayingXI: true },
            { name: 'Dev', isPlayingXI: true },
          ],
        },
      },
    });
    matches.set(match._id.toString(), match);

    const inn = new Innings({
      matchId: match._id,
      inningsNumber: 1,
      battingTeamKey: 'teamA',
      bowlingTeamKey: 'teamB',
      runs: 6,
      wickets: 0,
      legalBalls: 1,
      status: 'in_progress',
      openingStrikerId: match.teams.teamA.players[0]._id,
      openingNonStrikerId: match.teams.teamA.players[1]._id,
      openingBowlerId: match.teams.teamB.players[0]._id,
      currentStrikerId: match.teams.teamA.players[0]._id,
      currentNonStrikerId: match.teams.teamA.players[1]._id,
      currentBowlerId: match.teams.teamB.players[0]._id,
    });
    inningsList.push(inn);

    balls.push(
      new BallEvent({
        matchId: match._id,
        inningsId: inn._id,
        inningsNumber: 1,
        sequence: 1,
        overNumber: 0,
        ballInOver: 1,
        strikerId: match.teams.teamA.players[0]._id,
        nonStrikerId: match.teams.teamA.players[1]._id,
        bowlerId: match.teams.teamB.players[0]._id,
        deliveryType: 'normal',
        batterRuns: 6,
        totalRuns: 6,
        isLegalDelivery: true,
        countsAsBallFaced: true,
        idempotencyKey: 'pub-ball-1',
        recordedBy: match.assignedScorer,
        commentary: 'Massive six over long-on!',
      })
    );

    states.set(
      match._id.toString(),
      new MatchState({
        matchId: match._id,
        publicId: match.publicId,
        status: 'live',
        currentInningsNumber: 1,
        score: { runs: 6, wickets: 0, legalBalls: 1, oversDisplay: '0.1', runRate: 36 },
      })
    );

    // /live works without Authorization header
    const liveRes = await request(app).get('/api/v1/public/matches/live');
    assert.equal(liveRes.status, 200);
    assert.equal(liveRes.body.data.matches.length, 1);
    const liveMatch = liveRes.body.data.matches[0];
    assert.equal(liveMatch.assignedScorer, undefined);
    assert.equal(liveMatch.createdBy, undefined);
    assert.equal(liveMatch.activeScorerSession, undefined);
    assert.equal(liveMatch.liveState.score.runs, 6);

    // /:publicId/scorecard
    const scRes = await request(app).get('/api/v1/public/matches/sunmatch1/scorecard');
    assert.equal(scRes.status, 200);
    assert.equal(scRes.body.data.match.assignedScorer, undefined);
    assert.equal(scRes.body.data.innings[0].battingCard[0].sixes, 1);
    assert.equal(scRes.body.data.innings[0].score.oversDisplay, '0.1');

    // /:publicId/commentary
    const commRes = await request(app).get('/api/v1/public/matches/sunmatch1/commentary');
    assert.equal(commRes.status, 200);
    assert.equal(commRes.body.data.commentary[0].commentary, 'Massive six over long-on!');

    // Unknown & malformed publicId
    const notFound = await request(app).get('/api/v1/public/matches/missing99');
    assert.equal(notFound.status, 404);
    const invalid = await request(app).get('/api/v1/public/matches/bad-id!');
    assert.equal(invalid.status, 400);
  });
});
