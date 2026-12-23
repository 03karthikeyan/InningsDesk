import { apiClient } from './api.js';

function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ball-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function getScorecard(matchId) {
  const res = await apiClient.get(`/matches/${matchId}/scorecard`);
  return res.data;
}

export async function startInnings(matchId, payload) {
  const res = await apiClient.post(`/matches/${matchId}/innings/start`, payload);
  return res.data;
}

export async function recordBall(matchId, payload, idempotencyKey = createIdempotencyKey()) {
  const res = await apiClient.post(
    `/matches/${matchId}/score`,
    { ...payload, idempotencyKey },
    { headers: { 'Idempotency-Key': idempotencyKey } }
  );
  return res.data;
}

export async function undoLastBall(matchId, reason = 'Undo last delivery') {
  const res = await apiClient.post(`/matches/${matchId}/undo`, { reason });
  return res.data;
}

export async function correctBall(matchId, payload) {
  const res = await apiClient.post(`/matches/${matchId}/correct`, payload);
  return res.data;
}

export async function changeBowler(matchId, bowler) {
  const payload =
    typeof bowler === 'string' ? { bowlerId: bowler } : bowler;
  const res = await apiClient.post(`/matches/${matchId}/change-bowler`, payload);
  return res.data;
}

export async function changeStriker(matchId, payload = {}) {
  const res = await apiClient.post(`/matches/${matchId}/change-striker`, payload);
  return res.data;
}

export async function selectNextBatter(matchId, payload) {
  const res = await apiClient.post(`/matches/${matchId}/select-batter`, payload);
  return res.data;
}

export async function endInnings(matchId, reason = 'manual') {
  const res = await apiClient.post(`/matches/${matchId}/end-innings`, { reason });
  return res.data;
}

export async function editBallCommentary(matchId, ballId, payload) {
  const res = await apiClient.patch(
    `/matches/${matchId}/balls/${ballId}/commentary`,
    payload
  );
  return res.data;
}
