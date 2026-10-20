/** Stable cache key for a per-user, per-map collection instance. */
export function getCollectionKey(userId: string, mapId: string) {
  return JSON.stringify([userId, mapId]);
}
