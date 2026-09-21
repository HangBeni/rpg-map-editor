import { createFileRoute } from '@tanstack/react-router';
import { defineHooks, type Peer, type PeerContext } from 'crossws';
import z from 'zod';

// A user is "present" on a map while they keep pinging. If their pings stop
// (navigated away, tab frozen, crashed) they are dropped after PING_TIMEOUT.
const PING_TIMEOUT_MS = 30_000;
const SWEEP_INTERVAL_MS = 10_000;

// mapId -> userId -> last time we heard from them
const lastActive = new Map<string, Map<string, Date>>();
// mapId -> open connections currently on that map (used for broadcasting)
const mapPeers = new Map<string, Set<Peer>>();

const parseMessage = z.preprocess(
  (data: string) => JSON.parse(data),
  z.object({
    mapId: z.string(),
    userId: z.string(),
    type: z.enum(['subscribe', 'ping', 'unsubscribe']),
  })
);

type PresenceContext = PeerContext & {
  userId?: string;
  currentMap?: string;
};

function broadcast(mapId: string) {
  const peers = mapPeers.get(mapId);
  if (!peers || peers.size === 0) return;
  const users = lastActive.get(mapId);
  const payload = JSON.stringify({
    mapId,
    userIds: users ? Array.from(users.keys()) : [],
  });
  for (const peer of peers) {
    try {
      peer.send(payload);
    } catch {
      // peer is mid-close; ignore
    }
  }
}

function leaveMap(mapId: string, peer: Peer, userId?: string) {
  mapPeers.get(mapId)?.delete(peer);
  if (userId) lastActive.get(mapId)?.delete(userId);
  broadcast(mapId);
  if (lastActive.get(mapId)?.size === 0) lastActive.delete(mapId);
  if (mapPeers.get(mapId)?.size === 0) mapPeers.delete(mapId);
}

// Drop users whose pings have gone stale. This is the fallback for leavings
// that never send an explicit unsubscribe (hard tab close, crash, or a socket
// that stayed open while the client stopped pinging).
function sweep() {
  const now = Date.now();
  for (const [mapId, users] of lastActive) {
    let changed = false;
    for (const [userId, active] of users) {
      if (now - active.getTime() > PING_TIMEOUT_MS) {
        users.delete(userId);
        changed = true;
      }
    }
    if (changed) {
      broadcast(mapId);
      if (users.size === 0) lastActive.delete(mapId);
    }
  }
}
setInterval(sweep, SWEEP_INTERVAL_MS).unref?.();

const hooks = defineHooks({
  message(ws, message) {
    const parsed = parseMessage.safeParse(message.text());
    if (!parsed.success) return; // ignore malformed messages
    const msg = parsed.data;

    const ctx = ws.context as PresenceContext;
    ctx.userId = msg.userId;

    if (msg.type === 'ping') {
      lastActive.get(msg.mapId)?.set(msg.userId, new Date());
      return;
    }

    if (msg.type === 'unsubscribe') {
      if (ctx.currentMap === msg.mapId) ctx.currentMap = undefined;
      leaveMap(msg.mapId, ws, msg.userId);
      return;
    }

    // subscribe
    const prevMap = ctx.currentMap;
    if (prevMap && prevMap !== msg.mapId) {
      leaveMap(prevMap, ws, ctx.userId);
    }
    ctx.currentMap = msg.mapId;

    let users = lastActive.get(msg.mapId);
    if (!users) {
      users = new Map();
      lastActive.set(msg.mapId, users);
    }
    users.set(msg.userId, new Date());

    let peers = mapPeers.get(msg.mapId);
    if (!peers) {
      peers = new Set();
      mapPeers.set(msg.mapId, peers);
    }
    peers.add(ws);

    broadcast(msg.mapId);
  },
  close(ws) {
    const ctx = ws.context as PresenceContext;
    if (ctx.currentMap) {
      leaveMap(ctx.currentMap, ws, ctx.userId);
    }
  },
});

export const Route = createFileRoute('/api/ws')({
  server: {
    handlers: {
      GET: async () => {
        return Object.assign(
          new Response('websocket upgrade required', { status: 426 }),
          { crossws: hooks }
        );
      },
    },
  },
});
