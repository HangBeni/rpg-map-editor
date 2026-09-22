import type { Peer } from 'crossws';

/**
 * In-memory pub/sub for WebSocket-triggered collective refetches.
 *
 * The app runs as a single process (Vite dev / Bun production), so an
 * in-process channel registry is enough to fan a refetch signal out to every
 * connected client that subscribed to a channel.
 *
 * channel -> set of peers subscribed to that channel.
 */
const subscribers = new Map<string, Set<Peer>>();

/**
 * Subscribe a peer to refetch broadcasts for a channel.
 * Returns an unsubscribe function.
 */
export function subscribeRefetch(channel: string, peer: Peer): () => void {
  let set = subscribers.get(channel);
  if (!set) {
    set = new Set();
    subscribers.set(channel, set);
  }
  set.add(peer);
  return () => unsubscribeRefetch(channel, peer);
}

function unsubscribeRefetch(channel: string, peer: Peer) {
  const set = subscribers.get(channel);
  if (!set) return;
  set.delete(peer);
  if (set.size === 0) subscribers.delete(channel);
}

/**
 * Broadcast a refetch signal to every peer subscribed to a channel.
 * Called from tRPC mutations after a change that affects the channel's
 * collections.
 */
export function broadcastRefetch(channel: string) {
  const set = subscribers.get(channel);
  if (!set || set.size === 0) return;
  const payload = JSON.stringify({ type: 'refetch', channel });
  for (const peer of set) {
    try {
      peer.send(payload);
    } catch {
      // peer is mid-close; ignore
    }
  }
}
