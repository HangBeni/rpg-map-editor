import { RefetchChannel } from '@/utils/refetch-channels';

import { publishCollectionChange } from './collection-sync';

// In-process presence state. Assumes a single server instance; multi-instance
// deployments would need a shared store (e.g. Redis) for presence.
// Stored on globalThis so HMR re-evaluation doesn't
// wipe active sessions.
type PresencePeer = {
  userId: string;
  clientId?: string;
  readyRevision?: number;
  editing?: boolean;
  fields?: string[];
};
const globalForPresence = globalThis as typeof globalThis & {
  presenceSubscriptions?: Map<string, Map<symbol, PresencePeer>>;
};

const subscriptions = (globalForPresence.presenceSubscriptions ??= new Map());

const channel = (key: string) => `presence:${key}`;

function notifyPresence(key: string) {
  publishCollectionChange(channel(key));
}

function notifyMapPresence(mapId: string) {
  notifyPresence(mapId);
  publishCollectionChange(RefetchChannel.mapGmPresentation(mapId));
  // Discovery contains no presence identities; the authorized list returns counts.
  publishCollectionChange(RefetchChannel.sessionDiscovery);
}

export function listPresence(mapId: string) {
  return [
    ...new Set(
      [...(subscriptions.get(mapId)?.values() ?? [])].map((peer) => peer.userId)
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
  return joinPresenceKey(mapId, userId, signal, clientId, () =>
    notifyMapPresence(mapId)
  );
}

function joinPresenceKey(
  key: string,
  userId: string,
  signal: AbortSignal | undefined,
  clientId: string | undefined,
  notify: () => void
) {
  if (signal?.aborted) return () => {};
  const symbol = Symbol();
  const peers = subscriptions.get(key) ?? new Map<symbol, PresencePeer>();
  subscriptions.set(key, peers);
  peers.set(symbol, { userId, clientId });
  const leave = () => {
    signal?.removeEventListener('abort', leave);
    if (!peers.delete(symbol)) return;
    if (!peers.size) subscriptions.delete(key);
    notify();
  };
  signal?.addEventListener('abort', leave, { once: true });
  notify();
  return leave;
}

export function templateKey(templateId: string) {
  return `token:${templateId}`;
}

export type TemplatePresencePeer = {
  userId: string;
  editing: boolean;
  fields: string[];
};

export function joinTemplatePresence(
  templateId: string,
  userId: string,
  signal?: AbortSignal,
  clientId?: string
) {
  return joinPresenceKey(
    templateKey(templateId),
    userId,
    signal,
    clientId,
    () => notifyPresence(templateKey(templateId))
  );
}

/** One entry per user; multiple tabs merge, keeping the strongest signal. */
export function listTemplatePresence(
  templateId: string
): TemplatePresencePeer[] {
  const byUser = new Map<string, TemplatePresencePeer>();
  for (const peer of subscriptions.get(templateKey(templateId))?.values() ??
    []) {
    const existing = byUser.get(peer.userId);
    if (!existing) {
      byUser.set(peer.userId, {
        userId: peer.userId,
        editing: !!peer.editing,
        fields: [...(peer.fields ?? [])],
      });
    } else {
      existing.editing = existing.editing || !!peer.editing;
      for (const field of peer.fields ?? [])
        if (!existing.fields.includes(field)) existing.fields.push(field);
    }
  }
  return [...byUser.values()];
}

/** Id of a user holding the editing lock, excluding the given user. */
export function getTemplateLock(
  templateId: string,
  excludeUserId: string
): string | undefined {
  return listTemplatePresence(templateId).find(
    (peer) => peer.editing && peer.userId !== excludeUserId
  )?.userId;
}

export function setTemplateEditingState(
  templateId: string,
  userId: string,
  clientId: string | undefined,
  editing: boolean,
  fields: string[]
) {
  const peers = subscriptions.get(templateKey(templateId));
  if (!peers) return;
  const nextFields = fields.slice(0, 8);
  let changed = false;
  for (const peer of peers.values()) {
    if (peer.userId !== userId) continue;
    if (clientId && peer.clientId !== clientId) continue;
    if (
      peer.editing !== editing ||
      (peer.fields ?? []).join('\u0000') !== nextFields.join('\u0000')
    ) {
      peer.editing = editing;
      peer.fields = nextFields;
      changed = true;
    }
  }
  if (changed) notifyPresence(templateKey(templateId));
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
