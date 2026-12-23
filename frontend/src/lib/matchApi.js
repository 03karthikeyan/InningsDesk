import { apiClient } from './api.js';

export async function listMatches(params = {}) {
  const res = await apiClient.get('/matches', { params });
  return { matches: res.data.matches, meta: res.meta };
}

export async function getMatch(matchId) {
  const res = await apiClient.get(`/matches/${matchId}`);
  return res.data;
}

export async function createMatch(payload) {
  const res = await apiClient.post('/matches', payload);
  return res.data.match;
}

export async function updateMatch(matchId, payload) {
  const res = await apiClient.patch(`/matches/${matchId}`, payload);
  return res.data.match;
}

export async function startMatch(matchId, payload = {}) {
  const res = await apiClient.post(`/matches/${matchId}/start`, payload);
  return res.data.match;
}

export async function endMatch(matchId, payload = {}) {
  const res = await apiClient.post(`/matches/${matchId}/end`, payload);
  return res.data.match;
}

export async function getMatchPlayers(matchId) {
  const res = await apiClient.get(`/matches/${matchId}/players`);
  return res.data;
}

export async function addPlayer(matchId, payload) {
  const res = await apiClient.post(`/matches/${matchId}/players`, payload);
  return res.data;
}

export async function updatePlayer(matchId, playerId, payload) {
  const res = await apiClient.patch(`/matches/${matchId}/players/${playerId}`, payload);
  return res.data;
}
