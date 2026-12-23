import { Server } from 'socket.io';
import { buildCorsOptions } from '../config/cors.js';
import { verifyAccessToken } from '../utils/tokens.js';
import { getPublicScorecard } from '../services/public.service.js';
import { logger } from '../utils/logger.js';

const PUBLIC_ID_REGEX = /^[a-z0-9]{4,20}$/;

let ioInstance = null;

export function getMatchRoom(publicId) {
  return `match:${publicId}`;
}

export const LIVE_FEED_ROOM = 'matches:live';

export function initializeSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: buildCorsOptions(),
    pingInterval: 25000,
    pingTimeout: 20000,
    transports: ['websocket', 'polling'],
  });

  // Optional authentication: public viewers connect without tokens.
  ioInstance.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (token && typeof token === 'string') {
      try {
        const payload = verifyAccessToken(token);
        socket.data.user = {
          id: payload.sub,
          role: payload.role,
          email: payload.email,
        };
      } catch {
        socket.data.user = null;
      }
    }
    next();
  });

  ioInstance.on('connection', (socket) => {
    logger.info('Socket client connected', { socketId: socket.id });

    async function sendSnapshot(rawPublicId) {
      const publicId = typeof rawPublicId === 'string' ? rawPublicId.trim().toLowerCase() : '';
      if (!PUBLIC_ID_REGEX.test(publicId)) {
        socket.emit('match:error', { code: 'INVALID_PUBLIC_ID', message: 'Invalid match ID' });
        return null;
      }
      try {
        const scorecard = await getPublicScorecard(publicId);
        socket.emit('match:snapshot', scorecard);
        return publicId;
      } catch (error) {
        socket.emit('match:error', {
          code: error.code || 'SNAPSHOT_FAILED',
          message: error.message || 'Unable to load match snapshot',
        });
        return null;
      }
    }

    socket.on('match:subscribe', async (payload = {}) => {
      const publicId = typeof payload.publicId === 'string' ? payload.publicId.trim().toLowerCase() : '';
      if (!PUBLIC_ID_REGEX.test(publicId)) {
        socket.emit('match:error', { code: 'INVALID_PUBLIC_ID', message: 'Invalid match ID' });
        return;
      }
      await socket.join(getMatchRoom(publicId));
      await sendSnapshot(publicId);
    });

    socket.on('match:resync', async (payload = {}) => {
      await sendSnapshot(payload.publicId);
    });

    socket.on('match:unsubscribe', async (payload = {}) => {
      const publicId = typeof payload.publicId === 'string' ? payload.publicId.trim().toLowerCase() : '';
      if (PUBLIC_ID_REGEX.test(publicId)) {
        await socket.leave(getMatchRoom(publicId));
      }
    });

    socket.on('live:subscribe', async () => {
      await socket.join(LIVE_FEED_ROOM);
    });

    socket.on('live:unsubscribe', async () => {
      await socket.leave(LIVE_FEED_ROOM);
    });

    socket.on('disconnect', (reason) => {
      logger.info('Socket client disconnected', { socketId: socket.id, reason });
    });
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

export async function closeSocket() {
  if (!ioInstance) {
    return;
  }

  await new Promise((resolve) => {
    ioInstance.close(() => {
      ioInstance = null;
      resolve();
    });
  });
}
