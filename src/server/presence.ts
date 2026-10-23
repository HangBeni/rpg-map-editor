import { RefetchChannel } from '@/utils/refetch-channels';

import { publishCollectionChange } from './collection-sync';

// In-process presence state. Assumes a single server instance; multi-instance
// deployments would need a shared store (e.g. Redis) for presence.
// Stored on globalThis so HMR re-evaluation doesn't
// wipe active sessions.
const globalForPresence = globalThis as typeof globalThis & {
  presenceSubscriptions?: Map<
    string,
    Map<symbol, { userId: string; clientId?: string; readyRevision?: number }>
  >;
};

const subscriptions = (globalForPresence.presenceSubscriptions ??= new Map());

const channel = (mapId: string) => `presence:${mapId}`;

function notifyPresence(mapId: string) {
  publishCollectionChange(channel(mapId));
  publishCollectionChange(RefetchChannel.mapGmPresentation(mapId));
  // Discovery contains no presence identities; the authorized list returns counts.
  publishCollectionChange(RefetchChannel.sessionDiscovery);
}

export function listPresence(mapId: string) {
  return [
    ...new Set(
      [...(subscriptions.get(mapId)?.values() ?? [])].map(
        (peer) => peer.userId
      )
    ),
  ];
}

/** Each authorized subscription owns one registration, including duplicate tabs. */
export function joinPresence(
  mapId: string,
  userId: string,
  signal?: AbortSignal,
  clientId?: string
) {
  if (signal?.aborted) return () => {};
  const key = Symbol();
  const peers =
    subscriptions.get(mapId) ??
    new Map<
      symbol,
      { userId: string; clientId?: string; readyRevision?: number }
    >();
  subscriptions.set(mapId, peers);
  peers.set(key, { userId, clientId });
  const leave = () => {
    signal?.removeEventListener('abort', leave);
    if (!peers.delete(key)) return;
    if (!peers.size) subscriptions.delete(mapId);
    notifyPresence(mapId);
  };
  signal?.addEventListener('abort', leave, { once: true });
  notifyPresence(mapId);
  return leave;
}

export function audioReadiness(
  mapId: string,
  revision: number,
  userIds: string[]
) {
  const peers = [...(subscriptions.get(mapId)?.values() ?? [])].filter((peer) =>
    userIds.includes(peer.userId)
  );
  return {
    total: peers.length,
    ready: peers.filter((peer) => peer.readyRevision === revision).length,
  };
}

export function setAudioReady(
  mapId: string,
  userId: string,
  clientId: string,
  revision: number
) {
  const peers = [...(subscriptions.get(mapId)?.values() ?? [])].filter(
    (peer) => peer.userId === userId && peer.clientId === clientId
  );
  const changed = peers.some((peer) => peer.readyRevision !== revision);
  for (const peer of peers) peer.readyRevision = revision;
  if (changed) publishCollectionChange(RefetchChannel.mapGmPresentation(mapId));
  return !!peers.length;
}

