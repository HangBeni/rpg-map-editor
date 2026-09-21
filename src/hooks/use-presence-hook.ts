import { useEffect, useState } from 'react';
import z from 'zod';

import { clientEnv } from '@/utils/client-env';

const presenceMessage = z.preprocess(
  (data: string) => JSON.parse(data),
  z.object({
    mapId: z.string(),
    userIds: z.array(z.string()),
  })
);

const ws = new WebSocket(`ws://${clientEnv.VITE_PUBLIC_AUTH_BASE_URL}/api/ws`);

function send(
  type: 'subscribe' | 'ping' | 'unsubscribe',
  mapId?: string,
  userId?: string
) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type, mapId, userId }));
  }
}

export function usePresence({
  mapId,
  userId,
}: {
  mapId?: string;
  userId: string;
}) {
  const [presence, setPresence] = useState<string[]>([]);

  useEffect(() => {
    if (!mapId) return; // no map to track yet (new map)

    let pingTimer: ReturnType<typeof setInterval> | undefined;
    const stopPinging = () => {
      if (pingTimer) clearInterval(pingTimer);
      pingTimer = undefined;
    };
    const startPinging = () => {
      stopPinging();
      pingTimer = setInterval(() => send('ping', mapId, userId), 10_000);
    };

    // We're "present" only while online AND the socket is open. DevTools
    // "offline" keeps the socket open, so we must react to the browser's
    // online/offline events ourselves: unsubscribe when we go offline (the
    // open socket still delivers it), re-subscribe when we come back.
    let isPresent = false;
    const sync = () => {
      const present = navigator.onLine && ws.readyState === WebSocket.OPEN;
      if (present === isPresent) return;
      isPresent = present;
      if (present) {
        send('subscribe', mapId, userId);
        startPinging();
      } else {
        stopPinging();
        send('unsubscribe', mapId, userId); // no-op if the socket is closed
      }
    };

    const onMessage = (event: MessageEvent) => {
      try {
        const msg = presenceMessage.parse(event.data);
        // the socket is shared across maps, so only apply updates for this one
        if (msg.mapId === mapId) setPresence(msg.userIds);
      } catch {
        // ignore non-presence messages (acks, errors, etc.)
      }
    };

    ws.addEventListener('open', sync);
    ws.addEventListener('close', sync);
    ws.addEventListener('message', onMessage);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    sync(); // apply the current state immediately

    return () => {
      stopPinging();
      ws.removeEventListener('open', sync);
      ws.removeEventListener('close', sync);
      ws.removeEventListener('message', onMessage);
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
      send('unsubscribe', mapId, userId);
    };
  }, [mapId, userId]);

  return { presence, presenceLength: presence.length };
}
