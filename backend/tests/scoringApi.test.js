import { describe, it, before, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

let app;
let User;
let Match;
let Innings;
let BallEvent;
let MatchState;
let MatchCorrection;
let tokens;

const users = new Map();
const matches = new Map();
const inningsMap = new Map();
const ballMap = new Map();
const stateMap = new Map();
const corrections = [];
const orig = {};

function makeQuery(items) {
  let result = items;
  const q = {
    select: () => q,
    skip: (n) => {
      if (Array.isArray(result)) result = result.slice(n);
      return q;
    },
    limit: (n) => {
      if (Array.isArray(result)) result = result.slice(0, n);
      return q;
    },
    sort: (spec = {}) => {
      if (Array.isArray(result)) {
        const [[field, dir]] = Object.entries(spec);
        result = [...result].sort((a, b) => (a[field] - b[field]) * (dir < 0 ? -1 : 1));
      }
      return q;
    },
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return q;
}

function attachSave(doc, map, keyFn) {
  doc.save = async function save() {
    map.set(keyFn(this), this);
    return this;
  };
  return doc;
}

function matchFilter(doc, filter = {}) {
  for (const [k, v] of Object.entries(filter)) {
    if (v === undefined) continue;
    const docVal = doc[k];
    if (docVal?.toString?.() !== v?.toString?.()) {
      return false;
    }
  }
  return true;
}

before(async () => {
  process.env.NODE_ENV = 'test';
  const [{ createApp }, models, tokenUtils] = await Promise.all([
    import('../src/app.js'),
    import('../src/models/index.js'),
    import('../src/utils/tokens.js'),
  ]);
  app = createApp();
  User = models.User;
  Match = models.Match;
  Innings = models.Innings;
  BallEvent = models.BallEvent;
  MatchState = models.MatchState;
  MatchCorrection = models.MatchCorrection;
  tokens = tokenUtils;
});

beforeEach(() => {
  users.clear();
  matches.clear();
  inningsMap.clear();
  ballMap.clear();
  stateMap.clear();
  corrections.length = 0;

  orig.userFindById = User.findById;
  orig.matchFindById = Match.findById;
  orig.matchCreate = Match.create;
  orig.innFind = Innings.find;
  orig.innCreate = Innings.create;
  orig.ballFind = BallEvent.find;
  orig.ballFindOne = BallEvent.findOne;
  orig.ballCreate = BallEvent.create;
  orig.stateFindOne = MatchState.findOne;
  orig.stateCreate = MatchState.create;
  orig.corrCreate = MatchCorrection.create;

  User.findById = (id) => makeQuery(users.get(id?.toString()) || null);
  Match.findById = (id) => makeQuery(matches.get(id?.toString()) || null);
  Match.create = async (data) => {
    const doc = attachSave(new Match(data), matches, (d) => d._id.toString());
    matches.set(doc._id.toString(), doc);
    return doc;
  };
  Innings.find = (filter) => makeQuery([...inningsMap.values()].filter((d) => matchFilter(d, filter)));
  Innings.create = async (data) => {
    const doc = attachSave(new Innings(data), inningsMap, (d) => d._id.toString());
    inningsMap.set(doc._id.toString(), doc);
    return doc;
  };
  BallEvent.find = (filter) => makeQuery([...ballMap.values()].filter((d) => matchFilter(d, filter)));
  BallEvent.findOne = (filter) =>
    makeQuery([...ballMap.values()].find((d) => matchFilter(d, filter)) || null);
  BallEvent.create = async (data) => {
    const doc = attachSave(new BallEvent(data), ballMap, (d) => d._id.toString());
    ballMap.set(doc._id.toString(), doc);
    return doc;
  };
  MatchState.findOne = (filter) => makeQuery(stateMap.get(filter.matchId?.toString()) || null);
  MatchState.create = async (data) => {
    const doc = attachSave(new MatchState(data), stateMap, (d) => d.matchId.toString());
    stateMap.set(doc.matchId.toString(), doc);
    return doc;
  };
  MatchCorrection.create = async (data) => {
    const doc = new MatchCorrection(data);
    corrections.push(doc);
    return doc;
  };
});

afterEach(() => {
  User.findById = orig.userFindById;
  Match.findById = orig.matchFindById;
  Match.create = orig.matchCreate;
  Innings.find = orig.innFind;
  Innings.create = orig.innCreate;
  BallEvent.find = orig.ballFind;
  BallEvent.findOne = orig.ballFindOne;
  BallEvent.create = orig.ballCreate;
  MatchState.findOne = orig.stateFindOne;
  MatchState.create = orig.stateCreate;
  MatchCorrection.create = orig.corrCreate;
});

function setupLiveMatch() {
  const scorer = new User({
    _id: new mongoose.Types.ObjectId(),
    name: 'Scorer',
    email: 'scorer@local',
    passwordHash: 'hash',
    role: 'scorer',
    isActive: true,
  });
  users.set(scorer._id.toString(), scorer);

  const match = attachSave(
    new Match({
      name: '1-Over Shootout',
      ground: 'Main Park',
      matchDate: new Date(),
      oversPerInnings: 1,
      playersPerTeam: 3,
      status: 'live',
      assignedScorer: scorer._id,
      createdBy: scorer._id,
      toss: { winnerKey: 'teamA', decision: 'bat' },
      teams: {
        teamA: {
          key: 'teamA',
          name: 'Green XI',
          shortName: 'GX',
          players: [
            { name: 'A1', isPlayingXI: true },
            { name: 'A2', isPlayingXI: true },
            { name: 'A3', isPlayingXI: true },
          ],
        },
        teamB: {
          key: 'teamB',
          name: 'Ridge CC',
          shortName: 'RC',
          players: [
            { name: 'B1', isPlayingXI: true },
            { name: 'B2', isPlayingXI: true },
            { name: 'B3', isPlayingXI: true },
          ],
        },
      },
    }),
    matches,
    (d) => d._id.toString()
  );
  matches.set(match._id.toString(), match);

  return {
    match,
    scorerToken: tokens.signAccessToken(scorer),
    pA: match.teams.teamA.players.map((p) => p._id.toString()),
    pB: match.teams.teamB.players.map((p) => p._id.toString()),
  };
}

describe('Scoring API Integration Flow', () => {
  it('runs a full 1-over match with wide, no-ball free hit, wicket, idempotency, undo, correction, and auto result', async () => {
    const { match, scorerToken, pA, pB } = setupLiveMatch();
    const id = match._id.toString();
    const auth = `Bearer ${scorerToken}`;

    // Start innings 1
    const start1 = await request(app)
      .post(`/api/v1/matches/${id}/innings/start`)
      .set('Authorization', auth)
      .send({ strikerId: pA[0], nonStrikerId: pA[1], bowlerId: pB[0] });
    assert.equal(start1.status, 201);
    assert.equal(start1.body.data.innings.battingTeamKey, 'teamA');

    // Ball 1: 4 runs with idempotency key
    const ball1 = await request(app)
      .post(`/api/v1/matches/${id}/score`)
      .set('Authorization', auth)
      .set('Idempotency-Key', 'idem-ball-1')
      .send({ deliveryType: 'normal', runs: 4 });
    assert.equal(ball1.status, 201);
    assert.equal(ball1.body.data.state.score.runs, 4);
    assert.equal(ball1.body.data.state.score.oversDisplay, '0.1');

    // Duplicate idempotency key returns 200 without double-scoring
    const dupBall1 = await request(app)
      .post(`/api/v1/matches/${id}/score`)
      .set('Authorization', auth)
      .set('Idempotency-Key', 'idem-ball-1')
      .send({ deliveryType: 'normal', runs: 4 });
    assert.equal(dupBall1.status, 200);
    assert.equal(dupBall1.body.data.duplicate, true);
    assert.equal(dupBall1.body.data.scorecard.innings[0].score.runs, 4);

    // Wide (does not increment legalBalls)
    const wide = await request(app)
      .post(`/api/v1/matches/${id}/score`)
      .set('Authorization', auth)
      .send({ deliveryType: 'wide' });
    assert.equal(wide.body.data.state.score.runs, 5);
    assert.equal(wide.body.data.state.score.oversDisplay, '0.1');

    // No-ball with 1 run off bat -> activates free hit & rotates strike
    const noBall = await request(app)
      .post(`/api/v1/matches/${id}/score`)
      .set('Authorization', auth)
      .send({ deliveryType: 'no_ball', runs: 1 });
    assert.equal(noBall.body.data.state.score.runs, 7);
    assert.equal(noBall.body.data.state.score.oversDisplay, '0.1');
    assert.equal(noBall.body.data.state.freeHitActive, true);
    assert.equal(noBall.body.data.state.striker.playerId, pA[1]);

    // Undo no-ball restores 5/0 and clears free hit + creates MatchCorrection
    const undo = await request(app)
      .post(`/api/v1/matches/${id}/undo`)
      .set('Authorization', auth)
      .send({ reason: 'Misclick on no-ball' });
    assert.equal(undo.status, 200);
    assert.equal(undo.body.data.state.score.runs, 5);
    assert.equal(undo.body.data.state.freeHitActive, false);
    assert.equal(undo.body.data.state.striker.playerId, pA[0]);
    assert.equal(corrections.length, 1);
    assert.equal(corrections[0].action, 'undo');

    // Record wicket (caught) without nextBatterId -> sets needsNextBatter = true
    const wkt = await request(app)
      .post(`/api/v1/matches/${id}/score`)
      .set('Authorization', auth)
      .send({
        deliveryType: 'normal',
        wicket: { isWicket: true, dismissalType: 'caught', fielderId: pB[1] },
      });
    assert.equal(wkt.status, 201);
    assert.equal(wkt.body.data.state.score.wickets, 1);
    assert.equal(wkt.body.data.state.needsNextBatter, true);

    // Must select next batter before scoring next ball
    const blocked = await request(app)
      .post(`/api/v1/matches/${id}/score`)
      .set('Authorization', auth)
      .send({ deliveryType: 'normal', runs: 1 });
    assert.equal(blocked.status, 400);
    assert.equal(blocked.body.error.code, 'NEXT_BATTER_REQUIRED');

    // Select A3
    const nextBat = await request(app)
      .post(`/api/v1/matches/${id}/select-batter`)
      .set('Authorization', auth)
      .send({ batterId: pA[2] });
    assert.equal(nextBat.status, 200);
    assert.equal(nextBat.body.data.state.needsNextBatter, false);

    // Complete over (4 more legal balls -> 0.3, 0.4, 0.5, 1.0)
    for (const r of [0, 2, 1, 0]) {
      await request(app)
        .post(`/api/v1/matches/${id}/score`)
        .set('Authorization', auth)
        .send({ deliveryType: 'normal', runs: r });
    }

    const sc1 = await request(app)
      .get(`/api/v1/matches/${id}/scorecard`)
      .set('Authorization', auth);
    assert.equal(sc1.body.data.innings[0].status, 'completed');
    assert.equal(sc1.body.data.innings[0].endReason, 'overs_completed');
    assert.equal(sc1.body.data.innings[0].score.runs, 8);
    assert.equal(sc1.body.data.innings[0].score.oversDisplay, '1.0');

    // Start innings 2 (target = 9)
    const start2 = await request(app)
      .post(`/api/v1/matches/${id}/innings/start`)
      .set('Authorization', auth)
      .send({ strikerId: pB[0], nonStrikerId: pB[1], bowlerId: pA[0] });
    assert.equal(start2.status, 201);
    assert.equal(start2.body.data.state.target, 9);

    // Chase target in 2 deliveries: 6 then 4 -> auto-completes match!
    await request(app)
      .post(`/api/v1/matches/${id}/score`)
      .set('Authorization', auth)
      .send({ deliveryType: 'normal', runs: 6 });
    const winRes = await request(app)
      .post(`/api/v1/matches/${id}/score`)
      .set('Authorization', auth)
      .send({ deliveryType: 'normal', runs: 4 });

    assert.equal(winRes.body.data.scorecard.match.status, 'completed');
    assert.equal(winRes.body.data.scorecard.innings[1].endReason, 'target_reached');
    assert.equal(winRes.body.data.scorecard.match.result.winnerKey, 'teamB');
    assert.equal(winRes.body.data.scorecard.match.result.summary, 'Ridge CC won by 2 wickets');

    // Correct a ball and verify audit log
    const firstInn2BallId = winRes.body.data.scorecard.innings[1].commentary[0].id;
    const corr = await request(app)
      .post(`/api/v1/matches/${id}/correct`)
      .set('Authorization', auth)
      .send({
        ballEventId: firstInn2BallId,
        deliveryType: 'normal',
        runs: 4,
        reason: 'Was actually a boundary 4',
      });
    assert.equal(corr.status, 200);
    assert.equal(corrections.length, 2);
    assert.equal(corrections[1].action, 'correct');

    // Manual commentary edit
    const editComm = await request(app)
      .patch(`/api/v1/matches/${id}/balls/${firstInn2BallId}/commentary`)
      .set('Authorization', auth)
      .send({ commentary: 'Cracked through extra cover!' });
    assert.equal(editComm.status, 200);
    assert.equal(editComm.body.data.ballEvent.commentaryEdited, true);
  });
});
