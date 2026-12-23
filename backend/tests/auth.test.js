import { describe, it, before, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

let app;
let User;
let tokens;

const orig = {};
const store = new Map();

function makeUserDoc(data) {
  const doc = new User({
    _id: data._id || new mongoose.Types.ObjectId(),
    name: data.name,
    email: data.email,
    passwordHash: data.passwordHash,
    role: data.role,
    isActive: data.isActive ?? true,
    refreshTokenHash: data.refreshTokenHash ?? null,
    lastLoginAt: data.lastLoginAt ?? null,
  });

  doc.save = async function save() {
    store.set(this._id.toString(), this);
    return this;
  };
  return doc;
}

function queryResult(value) {
  const q = {
    select: () => q,
    sort: () => q,
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  };
  return q;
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
  tokens = tokenUtils;
});

beforeEach(() => {
  store.clear();
  orig.findOne = User.findOne;
  orig.findById = User.findById;
  orig.findByIdAndUpdate = User.findByIdAndUpdate;
  orig.find = User.find;
  orig.create = User.create;

  User.findOne = (filter) => {
    const match = [...store.values()].find((u) => u.email === filter.email);
    return queryResult(match || null);
  };
  User.findById = (id) => {
    const match = store.get(id?.toString()) || null;
    return queryResult(match);
  };
  User.findByIdAndUpdate = async (id, update) => {
    const match = store.get(id?.toString()) || null;
    if (match) {
      Object.assign(match, update);
    }
    return match;
  };
  User.find = () => queryResult([...store.values()]);
  User.create = async (data) => {
    const doc = makeUserDoc(data);
    store.set(doc._id.toString(), doc);
    return doc;
  };
});

afterEach(() => {
  User.findOne = orig.findOne;
  User.findById = orig.findById;
  User.findByIdAndUpdate = orig.findByIdAndUpdate;
  User.find = orig.find;
  User.create = orig.create;
});

describe('JWT Utilities', () => {
  it('enforces token type separation between access and refresh tokens', () => {
    const fakeUser = { id: '507f1f77bcf86cd799439011', role: 'admin', email: 'a@b.com' };
    const access = tokens.signAccessToken(fakeUser);
    const refresh = tokens.signRefreshToken(fakeUser);

    assert.equal(tokens.verifyAccessToken(access).type, 'access');
    assert.equal(tokens.verifyRefreshToken(refresh).type, 'refresh');
    assert.throws(() => tokens.verifyAccessToken(refresh), { name: 'JsonWebTokenError' });
    assert.throws(() => tokens.verifyRefreshToken(access), { name: 'JsonWebTokenError' });
  });
});

describe('Authentication & RBAC Endpoints', () => {
  it('rejects malformed login payload with 400 validation error', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ email: 'bad', password: '' });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });

  it('logs in, sets HttpOnly refresh cookie, fetches /me, rotates refresh token, detects reuse, and logs out', async () => {
    const hash = await User.hashPassword('CricketPass1!');
    const admin = makeUserDoc({
      name: 'Match Admin',
      email: 'admin@inningsdesk.local',
      passwordHash: hash,
      role: 'admin',
    });
    store.set(admin._id.toString(), admin);

    // Invalid password
    const badLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@inningsdesk.local', password: 'WrongPassword' });
    assert.equal(badLogin.status, 401);
    assert.equal(badLogin.body.error.code, 'INVALID_CREDENTIALS');

    // Valid login
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@inningsdesk.local', password: 'CricketPass1!' });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.success, true);
    assert.equal(loginRes.body.data.user.email, 'admin@inningsdesk.local');
    assert.equal(loginRes.body.data.user.passwordHash, undefined);
    assert.ok(loginRes.body.data.accessToken);

    const setCookieHeader = loginRes.headers['set-cookie']?.[0] || '';
    assert.match(setCookieHeader, /inningsdesk_rt=/);
    assert.match(setCookieHeader, /HttpOnly/i);
    const initialCookie = setCookieHeader.split(';')[0];

    // /me without token
    const unauthMe = await request(app).get('/api/v1/auth/me');
    assert.equal(unauthMe.status, 401);

    // /me with token
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.data.accessToken}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.user.role, 'admin');

    // Refresh token rotation
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [initialCookie]);
    assert.equal(refreshRes.status, 200);
    assert.ok(refreshRes.body.data.accessToken);
    const rotatedCookie = refreshRes.headers['set-cookie'][0].split(';')[0];
    assert.notEqual(rotatedCookie, initialCookie);

    // Reusing old refresh token triggers reuse detection & revokes session
    const reuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [initialCookie]);
    assert.equal(reuseRes.status, 401);
    assert.equal(reuseRes.body.error.code, 'REFRESH_REVOKED');
    assert.equal(admin.refreshTokenHash, null);

    // Logout clears cookie
    const logoutRes = await request(app).post('/api/v1/auth/logout');
    assert.equal(logoutRes.status, 200);
    assert.match(logoutRes.headers['set-cookie'][0], /inningsdesk_rt=;/);
  });

  it('enforces RBAC: scorer is forbidden from admin scorer management, admin is allowed', async () => {
    const hash = await User.hashPassword('CricketPass1!');
    const scorer = makeUserDoc({
      name: 'Ground Scorer',
      email: 'scorer@inningsdesk.local',
      passwordHash: hash,
      role: 'scorer',
    });
    const admin = makeUserDoc({
      name: 'Club Admin',
      email: 'admin@inningsdesk.local',
      passwordHash: hash,
      role: 'admin',
    });
    store.set(scorer._id.toString(), scorer);
    store.set(admin._id.toString(), admin);

    const scorerToken = tokens.signAccessToken(scorer);
    const adminToken = tokens.signAccessToken(admin);

    const forbiddenRes = await request(app)
      .post('/api/v1/auth/scorers')
      .set('Authorization', `Bearer ${scorerToken}`)
      .send({
        name: 'New Scorer',
        email: 'new@inningsdesk.local',
        password: 'NewPassword1!',
      });
    assert.equal(forbiddenRes.status, 403);
    assert.equal(forbiddenRes.body.error.code, 'INSUFFICIENT_ROLE');

    const createdRes = await request(app)
      .post('/api/v1/auth/scorers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'New Scorer',
        email: 'new@inningsdesk.local',
        password: 'NewPassword1!',
      });
    assert.equal(createdRes.status, 201);
    assert.equal(createdRes.body.data.user.role, 'scorer');
    assert.equal(createdRes.body.data.user.passwordHash, undefined);
  });
});
