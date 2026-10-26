import { TRPCError } from '@trpc/server';

import { getMapAccessRole } from '@/db/access';
import {
  COLLECTION_RESET_CHANNEL,
  collectionChanges,
} from '@/server/collection-sync';
import { waitForCollectionSyncReady } from '@/server/collection-sync-listener';
import { joinPresence, listPresence } from '@/server/presence';
import { getRefetchMapId, RefetchChannel } from '@/utils/refetch-channels';
import { syncListenInputSchema } from '@/utils/schemas/presence/validation';

import { protectedProcedure, router } from '../init';

export const syncRouter = router({
  /**
   * Subscription that streams refetch-channel change notifications to
   * the client. Row changes include a key so collections can fetch one row
   * through an authorized query. Other changes reload the authorized list.
   * The first event has a null channel and triggers a fresh list after
   * connect or reconnect. Map subscriptions also receive presence snapshots.
   *
   * @input mapId Optional map to subscribe to. When set, only events for
   *        that map (plus global channels) are forwarded and access is
   *        checked. When omitted, global channels are forwarded.
   * @yields An event with the channel name and, for presence changes on a
   *        subscribed map, the current presence list.
   */
  listen: protectedProcedure
    .input(syncListenInputSchema)
    .subscription(async function* ({ ctx, input, signal }) {
      if (
        input.mapId &&
        !(await getMapAccessRole(input.mapId, ctx.auth.user.id))
      ) {
        throw new TRPCError({ code: 'FORBIDDEN' });
      }

      // Subscribe before sending ready, so a change during the first list is
      // queued. A new ready event after reconnect triggers a fresh list.
      const events = collectionChanges(signal);
      const leave = input.mapId
        ? joinPresence(input.mapId, ctx.auth.user.id, signal, input.clientId)
        : undefined;
      try {
        // Wait until this instance is LISTENing before the first snapshot, so a
        // change committed during the connection window can't be missed. Skips
        // the wait when the listener is already live or in a failed/backoff state.
        await waitForCollectionSyncReady();
        yield {
          channel: null,
          presence: input.mapId ? listPresence(input.mapId) : undefined,
        };
        for await (const { channel, key } of events) {
          const isPresenceChange =
            !!input.mapId && channel === `presence:${input.mapId}`;
          const relevant =
            channel === COLLECTION_RESET_CHANNEL ||
            channel === RefetchChannel.mapList ||
            channel === RefetchChannel.tokenTemplateList ||
            channel === RefetchChannel.tileLibrary ||
            (!input.mapId && channel === RefetchChannel.sessionDiscovery) ||
            isPresenceChange ||
            (input.mapId && getRefetchMapId(channel) === input.mapId);
          if (!relevant) continue;
          const role = input.mapId
            ? await getMapAccessRole(input.mapId, ctx.auth.user.id)
            : null;
          if (input.mapId && !role) throw new TRPCError({ code: 'FORBIDDEN' });
          if (channel === COLLECTION_RESET_CHANNEL) {
            yield {
              channel: null,
              presence: input.mapId ? listPresence(input.mapId) : undefined,
              key: undefined,
            };
            continue;
          }
          const isGmHelperChange =
            !!input.mapId &&
            (channel === RefetchChannel.mapGmHelpers(input.mapId) ||
              channel === RefetchChannel.mapBuildPlan(input.mapId));
          if (isGmHelperChange) {
            if (role !== 'owner' && role !== 'gm') continue;
          }
          yield {
            channel: channel as string,
            presence:
              isPresenceChange && input.mapId
                ? listPresence(input.mapId)
                : undefined,
            key,
          };
        }
      } catch (error) {
        if (!signal?.aborted) throw error;
      } finally {
        leave?.();
      }
    }),
});
