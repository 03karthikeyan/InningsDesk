import { apiClient } from './api.js';

export async function fetchPublicMatches(params = {}) {
  const res = await apiClient.get('/public/matches', { params });
  return res.data;
}

export async function fetchLiveMatches() {
  const res = await apiClient.get('/public/matches/live');
  return res.data.matches;
}

export async function fetchPublicMatch(publicId) {
  const res = await apiClient.get(`/public/matches/${publicId}`);
  return res.data;
}

export async function fetchPublicScorecard(publicId) {
  const res = await apiClient.get(`/public/matches/${publicId}/scorecard`);
  return res.data;
}

export async function fetchPublicCommentary(publicId, params = {}) {
  const res = await apiClient.get(`/public/matches/${publicId}/commentary`, { params });
  return res;
}
