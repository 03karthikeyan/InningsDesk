import { getIO, getMatchRoom, LIVE_FEED_ROOM } from './index.js';
import { getPublicScorecard } from '../services/public.service.js';
import { logger } from '../utils/logger.js';

/**
 * Broadcasts an authoritative, public-sanitized scorecard snapshot
 * to all viewers watching a match room. Only server code calls this.
 */
export async function broadcastMatchUpdate(publicId, eventName, meta = {}) {
  const io = getIO();
  if (!io || !publicId) {
    return;
  }

  try {
    const scorecard = await getPublicScorecard(publicId);
    io.to(getMatchRoom(publicId)).emit(eventName, {
      ...scorecard,
      event: eventName,
      meta,
      broadcastAt: new Date().toISOString(),
    });

    if (
      eventName === 'match:started' ||
      eventName === 'match:ended' ||
      eventName === 'match:ball' ||
      eventName === 'match:correction' ||
      eventName === 'match:innings_changed'
    ) {
      io.to(LIVE_FEED_ROOM).emit('live:updated', {
        publicId,
        status: scorecard.match.status,
        score: scorecard.state?.score ?? null,
        event: eventName,
        broadcastAt: new Date().toISOString(),
      });
    }
  } catch (error) {
    logger.warn('Failed to broadcast match update', {
      publicId,
      eventName,
      message: error.message,
    });
  }
}
