import { useLiveQuery } from '@tanstack/react-db';
import { useMutation } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';

import { getMapPresenceCollection } from '@/collections/map-presence';

const PRESENCE_HEARTBEAT_MS = 5000;
const PRESENCE_TIMEOUT_MS = 15_000;

export interface MapViewer {
  isCurrentUser: boolean;
  userId: string;
  username: string;
}

interface UseMapPresenceOptions {
  mapId: string | undefined;
}

export function useMapPresence({ mapId }: UseMapPresenceOptions) {
  const { auth, trpc } = useRouteContext({
    from: '/_protected/map/$id',
  });
  const userId = auth?.user.id;
  const connectionId = useMemo(
    () => (mapId ? crypto.randomUUID() : null),
    [mapId]
  );
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [joinedPresence, setJoinedPresence] = useState<{
    mapId: string;
    username: string;
  } | null>(null);
  const [failedMapId, setFailedMapId] = useState<string | null>(null);

  const presenceCollection = useMemo(() => {
    if (!mapId || !userId) return null;
    return getMapPresenceCollection({ mapId, userId });
  }, [mapId, userId]);
  const livePresence = useLiveQuery(
    () => presenceCollection,
    [presenceCollection]
  );

  const { mutateAsync: touchPresence } = useMutation(
    trpc.presence.touch.mutationOptions()
  );
  const { mutate: leavePresence } = useMutation(
    trpc.presence.leave.mutationOptions()
  );

  useEffect(() => {
    if (!connectionId || !mapId || !userId) return;

    let active = true;
    let touchInFlight = false;
    const touch = async () => {
      if (touchInFlight) return;
      touchInFlight = true;

      try {
        const result = await touchPresence({ connectionId, mapId });
        if (active) {
          setJoinedPresence({ mapId, username: result.username });
          setFailedMapId(null);
        }
      } catch {
        if (active) setFailedMapId(mapId);
      } finally {
        touchInFlight = false;
      }
    };
    const leave = () => {
      leavePresence({ connectionId, mapId });
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') void touch();
    };
    const handleReconnect = () => void touch();

    void touch();

    const heartbeat = window.setInterval(
      () => void touch(),
      PRESENCE_HEARTBEAT_MS
    );
    const clock = window.setInterval(
      () => setCurrentTime(Date.now()),
      PRESENCE_HEARTBEAT_MS
    );
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleReconnect);
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', handleReconnect);

    return () => {
      active = false;
      window.clearInterval(heartbeat);
      window.clearInterval(clock);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleReconnect);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', handleReconnect);
      leave();
    };
  }, [connectionId, leavePresence, mapId, touchPresence, userId]);

  const viewers = useMemo(() => {
    if (!mapId || !userId) return [];

    const activePresenceByUser = new Map<
      string,
      { lastSeenAt: Date; username: string }
    >();
    for (const presence of livePresence.data ?? []) {
      if (presence.lastSeenAt.getTime() < currentTime - PRESENCE_TIMEOUT_MS) {
        continue;
      }

      const existingPresence = activePresenceByUser.get(presence.userId);
      if (
        !existingPresence ||
        presence.lastSeenAt > existingPresence.lastSeenAt
      ) {
        activePresenceByUser.set(presence.userId, {
          lastSeenAt: presence.lastSeenAt,
          username: presence.username,
        });
      }
    }

    if (joinedPresence?.mapId === mapId && !activePresenceByUser.has(userId)) {
      activePresenceByUser.set(userId, {
        lastSeenAt: new Date(currentTime),
        username: joinedPresence.username,
      });
    }

    return [...activePresenceByUser]
      .map(
        ([viewerUserId, presence]): MapViewer => ({
          isCurrentUser: viewerUserId === userId,
          userId: viewerUserId,
          username: presence.username,
        })
      )
      .sort((first, second) => {
        if (first.isCurrentUser !== second.isCurrentUser) {
          return first.isCurrentUser ? -1 : 1;
        }
        return first.username.localeCompare(second.username);
      });
  }, [currentTime, joinedPresence, livePresence.data, mapId, userId]);

  const isError = !!mapId && (failedMapId === mapId || livePresence.isError);
  const isLoading =
    !!mapId &&
    !isError &&
    (livePresence.isLoading || joinedPresence?.mapId !== mapId);

  return { isError, isLoading, viewers };
}
