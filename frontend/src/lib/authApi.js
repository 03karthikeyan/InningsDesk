import { apiClient, performTokenRefresh, setAccessToken } from './api.js';

export async function loginRequest(credentials) {
  const res = await apiClient.post('/auth/login', credentials);
  setAccessToken(res.data.accessToken);
  return res.data;
}

export async function refreshSessionRequest() {
  return performTokenRefresh();
}

export async function logoutRequest() {
  try {
    await apiClient.post('/auth/logout');
  } finally {
    setAccessToken(null);
  }
}

export async function fetchMe() {
  const res = await apiClient.get('/auth/me');
  return res.data.user;
}

export async function fetchScorers() {
  const res = await apiClient.get('/auth/scorers');
  return res.data.users;
}

export async function createScorerAccount(payload) {
  const res = await apiClient.post('/auth/scorers', payload);
  return res.data.user;
}

export async function updateScorerAccount(id, payload) {
  const res = await apiClient.patch(`/auth/scorers/${id}`, payload);
  return res.data.user;
}
