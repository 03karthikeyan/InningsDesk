import { describe, it, before, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

let app;
let User;
let Match;
let MatchState;
let tokens;

const users = new Map();
const matches = new Map();
const states = new Map();
const orig = {};

function makeQuery(result) {
  const q = {
    select: () => q,
    sort: () => q,
    skip: () => q,
    limit: () => q,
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
  MatchState = models.MatchState;
  tokens = tokenUtils;
});

beforeEach(() => {
  users.clear();
  matches.clear();
  states.clear();

  orig.userFindById = User.findById;
  orig.matchCreate = Match.create;
  orig.matchFind = Match.find;
  orig.matchFindById = Match.findById;
  orig.matchCount = Match.countDocuments;
  orig.stateCreate = MatchState.create;
  orig.stateFindOne = MatchState.findOne;
  orig.stateFindOneAndUpdate = MatchState.findOneAndUpdate;

  User.findById = (id) => makeQuery(users.get(id?.toString()) || null);

  Match.create = async (data) => {
    const doc = attachSave(new Match(data), matches, (d) => d._id.toString());
    matches.set(doc._id.toString(), doc);
    return doc;
  };

  Match.find = (filter = {}) => {
    const list = [...matches.values()].filter((m) => {
      if (filter.assignedScorer && m.assignedScorer?.toString() !== filter.assignedScorer.toString()) {
        return false;
      }
      if (filter.status && m.status !== filter.status) {
        return false;
      }
      if (filter.$or) {
        return filter.$or.some((cond) => {
          const [[field, regex]] = Object.entries(cond);
          const value = field.split('.').reduce((acc, part) => acc?.[part], m);
          return regex.test(String(value ?? ''));
        });
      }
      return true;
    });
    return makeQuery(list);
  };

  Match.countDocuments = async (filter = {}) => {
    const list = await Match.find(filter);
    return list.length;
  };

  Match.findById = (id) => makeQuery(matches.get(id?.toString()) || null);

  MatchState.create = async (data) => {
    const doc = attachSave(new MatchState(data), states, (d) => d.matchId.toString());
    states.set(doc.matchId.toString(), doc);
    return doc;
  };

  MatchState.findOne = (filter = {}) =>
    makeQuery(states.get(filter.matchId?.toString()) || null);

  MatchState.findOneAndUpdate = async (filter, update) => {
    const existing = states.get(filter.matchId?.toString());
    if (!existing) return null;
    Object.assign(existing, update);
    return existing;
  };
});

afterEach(() => {
  User.findById = orig.userFindById;
  Match.create = orig.matchCreate;
  Match.find = orig.matchFind;
  Match.findById = orig.matchFindById;
  Match.countDocuments = orig.matchCount;
  MatchState.create = orig.stateCreate;
  MatchState.findOne = orig.stateFindOne;
  MatchState.findOneAndUpdate = orig.stateFindOneAndUpdate;
});

function seedUsers() {
  const admin = new User({
    _id: new mongoose.Types.ObjectId(),
    name: 'Admin User',
    email: 'admin@test.local',
    passwordHash: 'hash',
    role: 'admin',
    isActive: true,
  });
  const scorer = new User({
    _id: new mongoose.Types.ObjectId(),
    name: 'Assigned Scorer',
    email: 'scorer@test.local',
    passwordHash: 'hash',
    role: 'scorer',
    isActive: true,
  });
  const otherScorer = new User({
    _id: new mongoose.Types.ObjectId(),
    name: 'Other Scorer',
    email: 'other@test.local',
    passwordHash: 'hash',
    role: 'scorer',
    isActive: true,
  });
  users.set(admin._id.toString(), admin);
  users.set(scorer._id.toString(), scorer);
  users.set(otherScorer._id.toString(), otherScorer);
  return {
    admin,
    scorer,
    otherScorer,
    adminToken: tokens.signAccessToken(admin),
    scorerToken: tokens.signAccessToken(scorer),
    otherToken: tokens.signAccessToken(otherScorer),
  };
}

describe('Match Creation & Player Management API', () => {
  it('validates team uniqueness, creates match with MatchState, and scopes scorer visibility', async () => {
    const { scorer, adminToken, scorerToken, otherToken } = seedUsers();

    // Reject identical team names
    const dupRes = await request(app)
      .post('/api/v1/matches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Duplicate Teams Match',
        ground: 'Central Ground',
        matchDate: '2026-12-27T07:00:00Z',
        oversPerInnings: 8,
        teamA: { name: 'Green XI' },
        teamB: { name: 'green xi' },
      });
    assert.equal(dupRes.status, 400);
    assert.equal(dupRes.body.error.code, 'VALIDATION_ERROR');

    // Create valid match
    const createRes = await request(app)
      .post('/api/v1/matches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Sunday Turf Friendly',
        ground: 'Sector 14 Turf',
        matchDate: '2026-12-27T07:00:00Z',
        oversPerInnings: 6,
        playersPerTeam: 3,
        assignedScorer: scorer._id.toString(),
        teamA: {
          name: 'Green XI',
          players: [{ name: 'Rohan', isCaptain: true }],
        },
        teamB: {
          name: 'Ridge CC',
          players: [{ name: 'Kabir', isCaptain: true, isWicketKeeper: true }],
        },
      });
    assert.equal(createRes.status, 201);
    const match = createRes.body.data.match;
    assert.equal(match.teams.teamA.shortName, 'GX');
    assert.equal(match.teams.teamB.shortName, 'RC');
    assert.equal(match.status, 'upcoming');
    assert.ok(states.has(match.id));

    // Assigned scorer sees it; unassigned scorer gets empty list & 403 on detail
    const assignedList = await request(app)
      .get('/api/v1/matches?search=Turf')
      .set('Authorization', `Bearer ${scorerToken}`);
    assert.equal(assignedList.status, 200);
    assert.equal(assignedList.body.data.matches.length, 1);

    const otherList = await request(app)
      .get('/api/v1/matches')
      .set('Authorization', `Bearer ${otherToken}`);
    assert.equal(otherList.status, 200);
    assert.equal(otherList.body.data.matches.length, 0);

    const deniedDetail = await request(app)
      .get(`/api/v1/matches/${match.id}`)
      .set('Authorization', `Bearer ${otherToken}`);
    assert.equal(deniedDetail.status, 403);
  });

  it('enforces player invariants, captain/WK uniqueness, start guards, live edit lock, and end flow', async () => {
    const { scorer, otherScorer, adminToken, scorerToken } = seedUsers();

    const createRes = await request(app)
      .post('/api/v1/matches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Evening Box Cricket',
        ground: 'Lakeside Arena',
        matchDate: '2026-12-28T14:00:00Z',
        oversPerInnings: 5,
        playersPerTeam: 2,
        assignedScorer: scorer._id.toString(),
        teamA: {
          name: 'Oakwood',
          players: [{ name: 'Amit', isCaptain: true, isPlayingXI: true }],
        },
        teamB: {
          name: 'Pinehill',
          players: [{ name: 'Vikram', isCaptain: true, isPlayingXI: true }],
        },
      });
    const matchId = createRes.body.data.match.id;

    // Cannot start without toss & >= 2 players per team
    const noTossStart = await request(app)
      .post(`/api/v1/matches/${matchId}/start`)
      .set('Authorization', `Bearer ${scorerToken}`)
      .send({});
    assert.equal(noTossStart.status, 400);
    assert.equal(noTossStart.body.error.code, 'TOSS_REQUIRED');

    // Add second player to teamA & promote to captain -> auto-demotes Amit
    const addA2 = await request(app)
      .post(`/api/v1/matches/${matchId}/players`)
      .set('Authorization', `Bearer ${scorerToken}`)
      .send({ teamKey: 'teamA', name: 'Dev', isCaptain: true, isWicketKeeper: true });
    assert.equal(addA2.status, 201);
    const captainsA = addA2.body.data.team.players.filter((p) => p.isCaptain);
    assert.equal(captainsA.length, 1);
    assert.equal(captainsA[0].name, 'Dev');

    // Playing XI cap enforcement (max 2)
    const capRes = await request(app)
      .post(`/api/v1/matches/${matchId}/players`)
      .set('Authorization', `Bearer ${scorerToken}`)
      .send({ teamKey: 'teamA', name: 'Extra Player', isPlayingXI: true });
    assert.equal(capRes.status, 400);
    assert.equal(capRes.body.error.code, 'PLAYING_XI_FULL');

    // Reserve player allowed outside Playing XI
    const subRes = await request(app)
      .post(`/api/v1/matches/${matchId}/players`)
      .set('Authorization', `Bearer ${scorerToken}`)
      .send({ teamKey: 'teamA', name: 'Sub Player', isPlayingXI: false });
    assert.equal(subRes.status, 201);

    // Add second player to teamB
    const addB2 = await request(app)
      .post(`/api/v1/matches/${matchId}/players`)
      .set('Authorization', `Bearer ${scorerToken}`)
      .send({ teamKey: 'teamB', name: 'Nikhil', isPlayingXI: true });
    assert.equal(addB2.status, 201);

    // Start match with toss
    const startRes = await request(app)
      .post(`/api/v1/matches/${matchId}/start`)
      .set('Authorization', `Bearer ${scorerToken}`)
      .send({ toss: { winnerKey: 'teamA', decision: 'bat' } });
    assert.equal(startRes.status, 200);
    assert.equal(startRes.body.data.match.status, 'live');
    assert.equal(states.get(matchId).status, 'live');

    // Structural edits locked once live
    const lockRes = await request(app)
      .patch(`/api/v1/matches/${matchId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ oversPerInnings: 10 });
    assert.equal(lockRes.status, 400);
    assert.equal(lockRes.body.error.code, 'MATCH_LOCKED');

    // Scorer reassignment IS allowed while live
    const reassignRes = await request(app)
      .patch(`/api/v1/matches/${matchId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedScorer: otherScorer._id.toString() });
    assert.equal(reassignRes.status, 200);

    // End match as abandoned
    const endRes = await request(app)
      .post(`/api/v1/matches/${matchId}/end`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ abandoned: true, summary: 'Rain stopped play' });
    assert.equal(endRes.status, 200);
    assert.equal(endRes.body.data.match.status, 'abandoned');
    assert.equal(states.get(matchId).status, 'abandoned');
  });
});
