import { createFileRoute } from '@tanstack/react-router';
import { defineHooks, type PeerContext } from 'crossws';
import z from 'zod';

import { subscribeRefetch } from '@/server/refetch-bus';

const parseMessage = z.preprocess(
  (data: string) => JSON.parse(data),
  z.object({
    type: z.enum(['subscribe', 'unsubscribe']),
    channel: z.string(),
  })
);

type RefetchContext = PeerContext & {
  unsubscribers?: Map<string, () => void>;
};

const hooks = defineHooks({
  message(ws, message) {
    const parsed = parseMessage.safeParse(message.text());
    if (!parsed.success) return;
    const msg = parsed.data;
    const ctx = ws.context as RefetchContext;
    if (!ctx.unsubscribers) ctx.unsubscribers = new Map();

    if (msg.type === 'subscribe') {
      // Ignore duplicate subscriptions for the same channel.
      if (ctx.unsubscribers.has(msg.channel)) return;
      ctx.unsubscribers.set(msg.channel, subscribeRefetch(msg.channel, ws));
    } else {
      ctx.unsubscribers.get(msg.channel)?.();
      ctx.unsubscribers.delete(msg.channel);
    }
  },
  close(ws) {
    const ctx = ws.context as RefetchContext;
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
