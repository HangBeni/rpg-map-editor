import { createFileRoute } from '@tanstack/react-router';
import { defineHooks, type PeerContext } from 'crossws';
import z from 'zod';

import { auth } from '@/auth';
import { getMapAccessRole } from '@/db/access';
import { subscribeRefetch } from '@/server/refetch-bus';
import { getRefetchMapId, RefetchChannel } from '@/utils/refetch-channels';

const parseMessage = z.preprocess(
  (data: string) => JSON.parse(data),
  z.object({
    type: z.enum(['subscribe', 'unsubscribe']),
    channel: z.string(),
  })
);

type RefetchContext = PeerContext & {
  unsubscribers?: Map<string, () => void>;
  requestedChannels?: Set<string>;
  closed?: boolean;
};

const hooks = defineHooks({
  async message(ws, message) {
    const parsed = parseMessage.safeParse(message.text());
    if (!parsed.success) return;
    const msg = parsed.data;
    const ctx = ws.context as RefetchContext;
    if (!ctx.unsubscribers) ctx.unsubscribers = new Map();
    if (!ctx.requestedChannels) ctx.requestedChannels = new Set();

    if (msg.type === 'subscribe') {
      // Ignore duplicate subscriptions for the same channel.
      if (ctx.requestedChannels.has(msg.channel)) return;
      ctx.requestedChannels.add(msg.channel);
      const session = await auth.api.getSession({
        headers: ws.request.headers,
      });
      if (ctx.closed || !ctx.requestedChannels.has(msg.channel)) return;
      if (!session) {
        ws.close(1008, 'Unauthorized');
        return;
      }
      const mapId = getRefetchMapId(msg.channel);
      const allowed = mapId
        ? !!(await getMapAccessRole(mapId, session.user.id))
        : msg.channel === RefetchChannel.mapList ||
          msg.channel === RefetchChannel.tokenTemplateList ||
          (msg.channel === RefetchChannel.mapSharedWith &&
            session.user.role === 'admin');
      if (ctx.closed || !ctx.requestedChannels.has(msg.channel)) return;
      if (!allowed) {
        ctx.requestedChannels.delete(msg.channel);
        return;
      }
      ctx.unsubscribers.set(msg.channel, subscribeRefetch(msg.channel, ws));
      ws.send(JSON.stringify({ type: 'subscribed', channel: msg.channel }));
    } else {
      ctx.requestedChannels.delete(msg.channel);
      ctx.unsubscribers.get(msg.channel)?.();
      ctx.unsubscribers.delete(msg.channel);
    }
  },
  close(ws) {
    const ctx = ws.context as RefetchContext;
    ctx.closed = true;
    ctx.requestedChannels?.clear();
    ctx.unsubscribers?.forEach((unsub) => unsub());
  },
});

export const Route = createFileRoute('/api/ws-refetch')({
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
