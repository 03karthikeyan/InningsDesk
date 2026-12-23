import { useEffect, useState } from 'react';
import { getSocket } from '../lib/socket.js';

const LIVE_EVENTS = [
  'match:snapshot',
  'match:ball',
  'match:correction',
  'match:innings_changed',
  'match:state_changed',
  'match:started',
  'match:ended',
];

export function useLiveMatchSocket(publicId, onScorecardUpdate) {
  const [status, setStatus] = useState('connecting');

  useEffect(() => {
    if (!publicId) return undefined;

    const socket = getSocket();

    const handleConnect = () => {
      setStatus('live');
      socket.emit('match:subscribe', { publicId });
    };

    const handleDisconnect = () => {
      setStatus('reconnecting');
    };

    const handleConnectError = () => {
      setStatus('offline');
    };

    const handlePayload = (payload) => {
      if (payload?.match?.publicId === publicId) {
        onScorecardUpdate?.(payload);
      }
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);

    for (const eventName of LIVE_EVENTS) {
      socket.on(eventName, handlePayload);
    }

    if (socket.connected) {
      setStatus('live');
      socket.emit('match:subscribe', { publicId });
    } else {
      setStatus('connecting');
      socket.connect();
    }

    return () => {
      socket.emit('match:unsubscribe', { publicId });
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      for (const eventName of LIVE_EVENTS) {
        socket.off(eventName, handlePayload);
      }
    };
  }, [publicId, onScorecardUpdate]);

  return status;
}
