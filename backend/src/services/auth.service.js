import { User } from '../models/User.js';
import { ApiError } from '../utils/apiError.js';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  timingSafeTokenEqual,
  verifyRefreshToken,
} from '../utils/tokens.js';

export async function loginUser({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash +refreshTokenHash');

  if (!user || !user.isActive) {
    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  user.refreshTokenHash = hashToken(refreshToken);
  user.lastLoginAt = new Date();
  await user.save();

  return {
    user: user.toSafeObject(),
    accessToken,
    refreshToken,
  };
}

export async function refreshUserSession(refreshToken) {
  if (!refreshToken) {
    throw ApiError.unauthorized('Refresh token required', 'REFRESH_TOKEN_MISSING');
  }

  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw ApiError.unauthorized('Refresh token expired. Please log in again.', 'REFRESH_EXPIRED');
    }
    throw ApiError.unauthorized('Invalid refresh token', 'REFRESH_INVALID');
  }

  const user = await User.findById(payload.sub).select('+refreshTokenHash');
  if (!user || !user.isActive || !user.refreshTokenHash) {
    throw ApiError.unauthorized('Session is no longer valid', 'SESSION_INVALID');
  }

  const incomingHash = hashToken(refreshToken);
  if (!timingSafeTokenEqual(user.refreshTokenHash, incomingHash)) {
    // Reuse detection: revoke stored token so stolen cookies cannot persist.
    user.refreshTokenHash = null;
    await user.save();
    throw ApiError.unauthorized('Refresh token has been revoked', 'REFRESH_REVOKED');
  }

  const nextAccessToken = signAccessToken(user);
  const nextRefreshToken = signRefreshToken(user);

  user.refreshTokenHash = hashToken(nextRefreshToken);
  await user.save();

  return {
    user: user.toSafeObject(),
    accessToken: nextAccessToken,
    refreshToken: nextRefreshToken,
  };
}

export async function logoutUser({ userId, refreshToken }) {
  if (userId) {
    await User.findByIdAndUpdate(userId, { refreshTokenHash: null });
    return;
  }

  if (refreshToken) {
    try {
      const payload = verifyRefreshToken(refreshToken);
      await User.findByIdAndUpdate(payload.sub, { refreshTokenHash: null });
    } catch {
      // Clear cookie regardless of expired/invalid token.
    }
  }
}

export async function createUserAccount({ name, email, password, role }) {
  const existing = await User.findOne({ email });
  if (existing) {
    throw ApiError.conflict('An account with this email already exists', null, 'EMAIL_EXISTS');
  }

  const passwordHash = await User.hashPassword(password);
  const user = await User.create({
    name,
    email,
    passwordHash,
    role,
    isActive: true,
  });

  return user.toSafeObject();
}

export async function listUsers() {
  const users = await User.find().sort({ role: 1, createdAt: -1 });
  return users.map((user) => user.toSafeObject());
}

export async function updateUserAccount(targetId, updates, actingAdminId) {
  const user = await User.findById(targetId).select('+refreshTokenHash');
  if (!user) {
    throw ApiError.notFound('User account not found', 'USER_NOT_FOUND');
  }

  if (updates.isActive === false && targetId === actingAdminId) {
    throw ApiError.badRequest('You cannot deactivate your own admin account', null, 'SELF_DEACTIVATE');
  }

  if (updates.name !== undefined) {
    user.name = updates.name;
  }
  if (updates.isActive !== undefined) {
    user.isActive = updates.isActive;
    if (!updates.isActive) {
      user.refreshTokenHash = null;
    }
  }
  if (updates.password !== undefined) {
    user.passwordHash = await User.hashPassword(updates.password);
    user.refreshTokenHash = null;
  }

  await user.save();
  return user.toSafeObject();
}
