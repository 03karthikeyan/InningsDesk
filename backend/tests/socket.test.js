import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { io as createClient } from 'socket.io-client';

let server;
let port;
let closeSocket;
let broadcastMatchUpdate;
let Match;
let Innings;
let BallEvent;
let MatchState;

const orig = {};
let mockMatch;
let mockState;

function makeQuery(result) {
  const q = {
    sort: () => q,
    limit: () => q,
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return q;
}

before(async () => {
  process.env.NODE_ENV = 'test';
  const [{ createApp }, socketMod, emitterMod, models] = await Promise.all([
    import('../src/app.js'),
    import('../src/socket/index.js'),
    import('../src/socket/emitter.js'),
    import('../src/models/index.js'),
  ]);

  closeSocket = socketMod.closeSocket;
  broadcastMatchUpdate = emitterMod.broadcastMatchUpdate;
  Match = models.Match;
  Innings = models.Innings;
  BallEvent = models.BallEvent;
  MatchState = models.MatchState;

  mockMatch = new Match({
    publicId: 'livews01',
    name: 'Live Socket Test',
    ground: 'Main Turf',
    matchDate: new Date(),
    oversPerInnings: 5,
    playersPerTeam: 2,
    status: 'live',
    assignedScorer: new mongoose.Types.ObjectId(),
    createdBy: new mongoose.Types.ObjectId(),
    teams: {
      teamA: { key: 'teamA', name: 'Alpha', shortName: 'ALP', players: [] },
      teamB: { key: 'teamB', name: 'Bravo', shortName: 'BRV', players: [] },
    },
  });
  mockState = new MatchState({
    matchId: mockMatch._id,
    publicId: mockMatch.publicId,
    status: 'live',
    currentInningsNumber: 1,
    score: { runs: 12, wickets: 1, legalBalls: 6, oversDisplay: '1.0', runRate: 12 },
  });

  orig.mFindOne = Match.findOne;
  orig.iFind = Innings.find;
  orig.bFind = BallEvent.find;
  orig.sFindOne = MatchState.findOne;

  Match.findOne = (filter) =>
    makeQuery(filter.publicId === mockMatch.publicId ? mockMatch : null);
  Innings.find = () => makeQuery([]);
  BallEvent.find = () => makeQuery([]);
  MatchState.findOne = () => makeQuery(mockState);

  const app = createApp();
  server = http.createServer(app);
  socketMod.initializeSocket(server);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = server.address().port;
});

after(async () => {
  Match.findOne = orig.mFindOne;
  Innings.find = orig.iFind;
  BallEvent.find = orig.bFind;
  MatchState.findOne = orig.sFindOne;

  await closeSocket();
  await new Promise((resolve) => server.close(resolve));
});

describe('Socket.IO Real-Time Updates', () => {
  it('sends sanitized snapshot on match:subscribe and broadcasts match:ball live', async () => {
    const client = createClient(`http://127.0.0.1:${port}`, {
      transports: ['websocket'],
      autoConnect: true,
    });

    try {
      const snapshot = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Snapshot timeout')), 4000);
        client.on('connect', () => {
          client.emit('match:subscribe', { publicId: 'livews01' });
        });
        client.on('match:snapshot', (data) => {
          clearTimeout(timer);
          resolve(data);
        });
        client.on('connect_error', (err) => {
          clearTimeout(timer);
          reject(err);
        });
      });

      assert.equal(snapshot.match.publicId, 'livews01');
      assert.equal(snapshot.match.assignedScorer, undefined);
      assert.equal(snapshot.state.score.runs, 12);

      // Update mock state to simulate a scored 4 and trigger server broadcast
      mockState.score = { runs: 16, wickets: 1, legalBalls: 7, oversDisplay: '1.1', runRate: 13.71 };

      const liveBall = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Broadcast timeout')), 4000);
        client.on('match:ball', (data) => {
          clearTimeout(timer);
          resolve(data);
        });
        broadcastMatchUpdate('livews01', 'match:ball', { sequence: 7 });
      });

      assert.equal(liveBall.event, 'match:ball');
      assert.equal(liveBall.state.score.runs, 16);
      assert.equal(liveBall.state.score.oversDisplay, '1.1');
      assert.equal(liveBall.match.assignedScorer, undefined);
    } finally {
      client.disconnect();
    }
  });
});
