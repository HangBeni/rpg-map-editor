import { collectionChanges, publishCollectionChange } from './collection-sync';

const TIMEOUT_MS = 30_000;
const sessions = new Map<
  string,
  Map<string, { userId: string; seen: number }>
>();

const channel = (mapId: string) => `presence:${mapId}`;

export function listPresence(mapId: string) {
  return [
    ...new Set(
      [...(sessions.get(mapId)?.values() ?? [])].map(
        (session) => session.userId
      )
    ),
  ];
}

export function pingPresence(mapId: string, sessionId: string, userId: string) {
  let mapSessions = sessions.get(mapId);
  if (!mapSessions) {
    mapSessions = new Map();
    sessions.set(mapId, mapSessions);
  }
  const isNew = !mapSessions.has(sessionId);
  mapSessions.set(sessionId, { userId, seen: Date.now() });
  if (isNew) publishCollectionChange(channel(mapId));
}

export function leavePresence(
  mapId: string,
  sessionId: string,
  userId: string
) {
  const mapSessions = sessions.get(mapId);
  if (mapSessions?.get(sessionId)?.userId !== userId) return;
  mapSessions.delete(sessionId);
  if (mapSessions.size === 0) sessions.delete(mapId);
  publishCollectionChange(channel(mapId));
}

export function presenceChanges(mapId: string, signal?: AbortSignal) {
  return collectionChanges(signal);
}

setInterval(() => {
  const now = Date.now();
  for (const [mapId, mapSessions] of sessions) {
    let changed = false;
    for (const [sessionId, session] of mapSessions) {
      if (now - session.seen <= TIMEOUT_MS) continue;
      mapSessions.delete(sessionId);
      changed = true;
    }
    if (mapSessions.size === 0) sessions.delete(mapId);
    if (changed) publishCollectionChange(channel(mapId));
  }
}, 10_000).unref?.();
