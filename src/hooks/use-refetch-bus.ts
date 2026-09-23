import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import z from 'zod';

import { clientEnv } from '@/utils/client-env';

const refetchMessage = z.preprocess(
  (data: string) => JSON.parse(data),
  z.object({
    type: z.enum(['refetch', 'subscribed']),
    channel: z.string(),
  })
);

// channel -> set of callbacks to invoke when that channel refetches.
const listeners = new Map<string, Set<() => void>>();

let socket: WebSocket | undefined;
let socketOpen = false;
let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

function send(message: object) {
  if (socket && socketOpen) {
    socket.send(JSON.stringify(message));
  }
}

function resubscribeAll() {
  for (const channel of listeners.keys()) {
    send({ type: 'subscribe', channel });
  }
}

function connect() {
  if (socket || typeof window === 'undefined') return;
  const baseUrl = clientEnv.VITE_PUBLIC_AUTH_BASE_URL.replace(/\/$/, '');
  socket = new WebSocket(`${baseUrl}/api/ws-refetch`);
  socket.addEventListener('open', () => {
    socketOpen = true;
    // Re-subscribe to every active channel after (re)connect.
    resubscribeAll();
  });
  socket.addEventListener('close', () => {
    socketOpen = false;
    socket = undefined;
    // Reconnect if there are still active listeners.
    if (listeners.size > 0 && !reconnectTimer) {
      reconnectTimer = setTimeout(() => {
        reconnectTimer = undefined;
        connect();
      }, 1000);
    }
  });
  socket.addEventListener('message', (event) => {
    try {
      const msg = refetchMessage.parse(event.data);
      const set = listeners.get(msg.channel);
      if (set) for (const cb of set) cb();
    } catch {
      // ignore unrelated messages
    }
  });
}

/**
 * Subscribe to refetch broadcasts for a channel. The callback is invoked each
 * time the server broadcasts a refetch for that channel. Returns an
 * unsubscribe function.
 */
export function onRefetch(channel: string, callback: () => void): () => void {
  let set = listeners.get(channel);
  if (!set) {
    set = new Set();
    listeners.set(channel, set);
  }
  set.add(callback);
  connect();
  send({ type: 'subscribe', channel });
  return () => {
    set.delete(callback);
    if (set.size === 0) {
      listeners.delete(channel);
      send({ type: 'unsubscribe', channel });
    }
  };
}

/**
 * React hook: invoke `callback` whenever the server broadcasts a refetch for
 * `channel`. Subscribes on mount, unsubscribes on unmount.
 */
export function useRefetchBroadcast(channel: string, callback: () => void) {
  const callbackRef = useRef(callback);
  // oxlint-disable-next-line react/refs
  callbackRef.current = callback;
  useEffect(() => onRefetch(channel, () => callbackRef.current()), [channel]);
}

export function useRefetchQuery(channel: string, queryKey: QueryKey) {
  const queryClient = useQueryClient();
  useRefetchBroadcast(channel, () => {
    void queryClient.invalidateQueries({ queryKey });
  });
}
