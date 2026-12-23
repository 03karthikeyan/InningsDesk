import {
  addPlayer,
  createMatch,
  endMatch,
  getMatchById,
  getMatchPlayers,
  listMatches,
  startMatch,
  updateMatch,
  updatePlayer,
} from '../services/match.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { broadcastMatchUpdate } from '../socket/emitter.js';

export async function createMatchHandler(req, res) {
  const match = await createMatch(req.body, req.user);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Match created',
    data: { match },
  });
}

export async function listMatchesHandler(req, res) {
  const { matches, meta } = await listMatches(req.query, req.user);
  return sendSuccess(res, {
    message: 'Matches retrieved',
    data: { matches },
    meta,
  });
}

export async function getMatchHandler(req, res) {
  const result = await getMatchById(req.params.id, req.user);
  return sendSuccess(res, {
    message: 'Match retrieved',
    data: result,
  });
}

export async function updateMatchHandler(req, res) {
  const match = await updateMatch(req.params.id, req.body);
  return sendSuccess(res, {
    message: 'Match updated',
    data: { match },
  });
}

export async function startMatchHandler(req, res) {
  const match = await startMatch(req.params.id, req.body, req.user);
  await broadcastMatchUpdate(match.publicId, 'match:started');
  return sendSuccess(res, {
    message: 'Match started',
    data: { match },
  });
}

export async function endMatchHandler(req, res) {
  const match = await endMatch(req.params.id, req.body, req.user);
  await broadcastMatchUpdate(match.publicId, 'match:ended');
  return sendSuccess(res, {
    message: 'Match ended',
    data: { match },
  });
}

export async function getPlayersHandler(req, res) {
  const roster = await getMatchPlayers(req.params.id, req.user);
  return sendSuccess(res, {
    message: 'Match players retrieved',
    data: roster,
  });
}

export async function addPlayerHandler(req, res) {
  const result = await addPlayer(req.params.id, req.body, req.user);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Player added',
    data: result,
  });
}

export async function updatePlayerHandler(req, res) {
  const result = await updatePlayer(req.params.id, req.params.playerId, req.body, req.user);
  return sendSuccess(res, {
    message: 'Player updated',
    data: result,
  });
}
