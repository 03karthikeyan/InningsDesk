import axios from 'axios';
import { API_BASE_URL } from './constants.js';

let accessToken = null;
let refreshPromise = null;
let onAuthCleared = null;

export function setAccessToken(token) {
  accessToken = token || null;
}

export function getAccessToken() {
  return accessToken;
}

export function registerAuthClearedHandler(handler) {
  onAuthCleared = handler;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

function normalizeError(error) {
  const serverPayload = error.response?.data;
  const normalized = new Error(
    serverPayload?.message || error.message || 'Unable to reach server'
  );
  normalized.status = error.response?.status ?? 0;
  normalized.code = serverPayload?.error?.code || 'NETWORK_ERROR';
  normalized.details = serverPayload?.error?.details || null;
  return normalized;
}

async function performTokenRefresh() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${API_BASE_URL}/auth/refresh`, {}, { withCredentials: true, timeout: 10000 })
      .then((res) => {
        const nextToken = res.data?.data?.accessToken || null;
        setAccessToken(nextToken);
        return res.data?.data || null;
      })
      .catch(() => {
        setAccessToken(null);
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

apiClient.interceptors.request.use((config) => {
  if (accessToken && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const url = originalRequest?.url || '';
    const isAuthRoute = url.includes('/auth/login') || url.includes('/auth/refresh');

    if (status === 401 && !originalRequest._retry && !isAuthRoute && accessToken) {
      originalRequest._retry = true;
      const refreshed = await performTokenRefresh();
      if (refreshed?.accessToken) {
        originalRequest.headers.Authorization = `Bearer ${refreshed.accessToken}`;
        return apiClient(originalRequest);
      }
      onAuthCleared?.();
    }

    return Promise.reject(normalizeError(error));
  }
);

export async function fetchApiHealth() {
  const response = await apiClient.get('/health');
  return response.data;
}

export { performTokenRefresh };
