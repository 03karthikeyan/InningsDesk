import {
  createUserAccount,
  listUsers,
  loginUser,
  logoutUser,
  refreshUserSession,
  updateUserAccount,
} from '../services/auth.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  clearRefreshCookie,
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
} from '../utils/tokens.js';

export async function login(req, res) {
  const { user, accessToken, refreshToken } = await loginUser(req.body);
  setRefreshCookie(res, refreshToken);

  return sendSuccess(res, {
    message: 'Login successful',
    data: {
      user,
      accessToken,
    },
  });
}

export async function refresh(req, res) {
  const incomingToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
  const { user, accessToken, refreshToken } = await refreshUserSession(incomingToken);
  setRefreshCookie(res, refreshToken);

  return sendSuccess(res, {
    message: 'Session refreshed',
    data: {
      user,
      accessToken,
    },
  });
}

export async function logout(req, res) {
  const incomingToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
  await logoutUser({ userId: req.user?.id, refreshToken: incomingToken });
  clearRefreshCookie(res);

  return sendSuccess(res, {
    message: 'Logged out successfully',
    data: null,
  });
}

export async function me(req, res) {
  return sendSuccess(res, {
    message: 'Authenticated user retrieved',
    data: { user: req.user },
  });
}

export async function createScorer(req, res) {
  const user = await createUserAccount(req.body);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'User account created',
    data: { user },
  });
}

export async function getScorers(_req, res) {
  const users = await listUsers();

  return sendSuccess(res, {
    message: 'Accounts retrieved',
    data: { users },
  });
}

export async function patchScorer(req, res) {
  const user = await updateUserAccount(req.params.id, req.body, req.user.id);

  return sendSuccess(res, {
    message: 'Account updated',
    data: { user },
  });
}
