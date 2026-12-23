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
let tokens;

const users = new Map();
const matches = new Map();
const inningsMap = new Map();
const ballMap = new Map();
const stateMap = new Map();
const orig = {};

function makeQuery(items) {
  let result = items;
  const q = {
    select: () => q,
    skip: () => q,
    limit: () => q,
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
    if (doc[k]?.toString?.() !== v?.toString?.()) return false;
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
  tokens = tokenUtils;
});

beforeEach(() => {
  users.clear();
  matches.clear();
  inningsMap.clear();
  ballMap.clear();
  stateMap.clear();

  orig.uById = User.findById;
  orig.mById = Match.findById;
  orig.mCreate = Match.create;
  orig.iFind = Innings.find;
  orig.iCreate = Innings.create;
  orig.bFind = BallEvent.find;
  orig.bFindOne = BallEvent.findOne;
  orig.bCreate = BallEvent.create;
  orig.sFindOne = MatchState.findOne;
  orig.sFindOneAndUpdate = MatchState.findOneAndUpdate;
  orig.sCreate = MatchState.create;

  User.findById = (id) => makeQuery(users.get(id?.toString()) || null);
  Match.findById = (id) => makeQuery(matches.get(id?.toString()) || null);
  Match.create = async (data) => {
    const doc = attachSave(new Match(data), matches, (d) => d._id.toString());
    matches.set(doc._id.toString(), doc);
    return doc;
  };
  Innings.find = (f) => makeQuery([...inningsMap.values()].filter((d) => matchFilter(d, f)));
  Innings.create = async (data) => {
    const doc = attachSave(new Innings(data), inningsMap, (d) => d._id.toString());
    inningsMap.set(doc._id.toString(), doc);
    return doc;
  };
  BallEvent.find = (f) => makeQuery([...ballMap.values()].filter((d) => matchFilter(d, f)));
  BallEvent.findOne = (f) =>
    makeQuery([...ballMap.values()].find((d) => matchFilter(d, f)) || null);
  BallEvent.create = async (data) => {
    const doc = attachSave(new BallEvent(data), ballMap, (d) => d._id.toString());
    ballMap.set(doc._id.toString(), doc);
    return doc;
  };
  MatchState.findOne = (f) => makeQuery(stateMap.get(f.matchId?.toString()) || null);
  MatchState.findOneAndUpdate = async (f, update) => {
    const s = stateMap.get(f.matchId?.toString());
    if (s) Object.assign(s, update);
    return s || null;
  };
  MatchState.create = async (data) => {
    const doc = attachSave(new MatchState(data), stateMap, (d) => d.matchId.toString());
    stateMap.set(doc.matchId.toString(), doc);
    return doc;
  };
});

afterEach(() => {
  User.findById = orig.uById;
  Match.findById = orig.mById;
  Match.create = orig.mCreate;
  Innings.find = orig.iFind;
  Innings.create = orig.iCreate;
  BallEvent.find = orig.bFind;
  BallEvent.findOne = orig.bFindOne;
  BallEvent.create = orig.bCreate;
  MatchState.findOne = orig.sFindOne;
  MatchState.findOneAndUpdate = orig.sFindOneAndUpdate;
  MatchState.create = orig.sCreate;
});

describe('Gully Mode: Typed Names, Catch Fielder & Powerplay Overs', () => {
  it('supports starting empty-squad matches, typing batters/bowlers/fielders live, and tracking powerplay overs', async () => {
    const admin = new User({
      _id: new mongoose.Types.ObjectId(),
      name: 'Gully Admin',
      email: 'gully@local',
      passwordHash: 'hash',
      role: 'admin',
      isActive: true,
    });
    users.set(admin._id.toString(), admin);
    const auth = `Bearer ${tokens.signAccessToken(admin)}`;

    // Create 4-over match with ZERO pre-added players and 1 Powerplay over
    const createRes = await request(app)
      .post('/api/v1/matches')
      .set('Authorization', auth)
      .send({
        name: 'Street Turf Clash',
        ground: 'Gully Lane',
        matchDate: '2026-12-23T12:00:00Z',
        oversPerInnings: 4,
        playersPerTeam: 11,
        teamA: { name: 'Lane Boys' },
        teamB: { name: 'Park XI' },
        rules: { powerplayOvers: 1 },
      });
    assert.equal(createRes.status, 201);
    const matchId = createRes.body.data.match.id;

    // Start match with ZERO players pre-added (only toss required!)
    const startRes = await request(app)
      .post(`/api/v1/matches/${matchId}/start`)
      .set('Authorization', auth)
      .send({ toss: { winnerKey: 'teamA', decision: 'bat' } });
    assert.equal(startRes.status, 200);
    assert.equal(startRes.body.data.match.status, 'live');

    // Start innings by typing player names directly
    const innRes = await request(app)
      .post(`/api/v1/matches/${matchId}/innings/start`)
      .set('Authorization', auth)
      .send({
        strikerName: 'Chintu',
        nonStrikerName: 'Bunty',
        bowlerName: 'Raju',
      });
    assert.equal(innRes.status, 201);
    assert.equal(innRes.body.data.state.striker.name, 'Chintu');
    assert.equal(innRes.body.data.state.currentBowler.name, 'Raju');
    assert.equal(innRes.body.data.state.powerplayOvers, 1);
    assert.equal(innRes.body.data.state.isPowerplay, true);

    // Ball 1: Caught wicket with manually typed fielder AND typed next batter!
    // Must NOT trigger premature all-out even though only 2 batters existed before this ball!
    const wktRes = await request(app)
      .post(`/api/v1/matches/${matchId}/score`)
      .set('Authorization', auth)
      .send({
        deliveryType: 'normal',
        wicket: {
          isWicket: true,
          dismissalType: 'caught',
          fielderName: 'Vicky',
        },
        nextBatterName: 'Sonu',
      });
    assert.equal(wktRes.status, 201);
    assert.equal(wktRes.body.data.scorecard.innings[0].status, 'in_progress');
    assert.equal(wktRes.body.data.state.score.wickets, 1);
    assert.equal(wktRes.body.data.state.striker.name, 'Sonu');
    assert.equal(
      wktRes.body.data.scorecard.innings[0].battingCard[0].dismissalText,
      'c Vicky b Raju'
    );
    assert.equal(wktRes.body.data.state.isPowerplay, true);

    // Bowl remaining 5 balls of over 1 -> powerplay ends!
    for (const r of [1, 4, 0, 2, 1]) {
      const b = await request(app)
        .post(`/api/v1/matches/${matchId}/score`)
        .set('Authorization', auth)
        .send({ deliveryType: 'normal', runs: r });
      assert.equal(b.status, 201);
    }

    const scAfterOver1 = await request(app)
      .get(`/api/v1/matches/${matchId}/scorecard`)
      .set('Authorization', auth);
    assert.equal(scAfterOver1.body.data.innings[0].score.oversDisplay, '1.0');
    assert.equal(scAfterOver1.body.data.innings[0].isPowerplay, false);
    assert.equal(scAfterOver1.body.data.innings[0].needsNextBowler, true);

    // Change bowler by typing a brand-new bowler name
    const nextBowl = await request(app)
      .post(`/api/v1/matches/${matchId}/change-bowler`)
      .set('Authorization', auth)
      .send({ bowlerName: 'Monu' });
    assert.equal(nextBowl.status, 200);
    assert.equal(nextBowl.body.data.state.currentBowler.name, 'Monu');
  });
});
