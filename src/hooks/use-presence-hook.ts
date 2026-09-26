import { useRouteContext } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import { subscribeCollection } from '@/collections/utils/subscribe';

export function usePresence({ mapId }: { mapId?: string }) {
  const { trpcClient } = useRouteContext({ from: '/_protected/map/$id' });
  const [current, setCurrent] = useState<{ mapId: string; users: string[] }>();
  const presence = current && current.mapId === mapId ? current.users : [];

  useEffect(() => {
    if (!mapId) return;

    const sessionId = crypto.randomUUID();
    const input = { mapId, sessionId };
    let subscription: ReturnType<typeof subscribeCollection> | undefined;
    const ping = () => {
      if (navigator.onLine) {
        void trpcClient.presence.ping.mutate(input).catch(() => undefined);
      }
    };
    const disconnect = () => {
      subscription?.unsubscribe();
      subscription = undefined;
      void trpcClient.presence.leave.mutate(input).catch(() => undefined);
      setCurrent({ mapId, users: [] });
    };
    const connect = () => {
      if (!navigator.onLine || subscription) return;
      subscription = subscribeCollection(
        trpcClient,
        mapId,
        `presence:${mapId}`,
        ({ presence }) => setCurrent({ mapId, users: presence ?? [] })
      );
      ping();
    };

    connect();
    const timer = setInterval(ping, 10_000);
    window.addEventListener('online', connect);
    window.addEventListener('offline', disconnect);

    return () => {
      clearInterval(timer);
      window.removeEventListener('online', connect);
      window.removeEventListener('offline', disconnect);
      subscription?.unsubscribe();
      void trpcClient.presence.leave.mutate(input).catch(() => undefined);
    };
  }, [mapId, trpcClient]);

  return { presence, presenceLength: presence.length };
}
