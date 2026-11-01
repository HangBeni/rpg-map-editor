import { TRPCError } from '@trpc/server';

import { getMapAccessRole, getTokenTemplateAccessRole } from '@/db/access';
import {
  COLLECTION_RESET_CHANNEL,
  collectionChanges,
} from '@/server/collection-sync';
import { waitForCollectionSyncReady } from '@/server/collection-sync-listener';
import {
  joinPresence,
  joinTemplatePresence,
  listPresence,
  listTemplatePresence,
  setTemplateEditingState,
  templateKey,
} from '@/server/presence';
import { getRefetchMapId, RefetchChannel } from '@/utils/refetch-channels';
import {
  syncListenInputSchema,
  syncSetTemplateEditingSchema,
} from '@/utils/schemas/presence/validation';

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
   * @input templateId Optional token template to subscribe to for editing
   *        presence. The subscriber receives templatePresence snapshots.
   * @yields An event with the channel name and, for presence changes on a
   *        subscribed map or template, the current presence list.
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
      if (
        input.templateId &&
        !(await getTokenTemplateAccessRole(
          input.templateId,
          ctx.auth.user.id
        ))
      ) {
        throw new TRPCError({ code: 'FORBIDDEN' });
      }

      // Subscribe before sending ready, so a change during the first list is
      // queued. A new ready event after reconnect triggers a fresh list.
      const events = collectionChanges(signal);
      const leaves: Array<() => void> = [];
      if (input.mapId)
        leaves.push(
          joinPresence(input.mapId, ctx.auth.user.id, signal, input.clientId)
        );
      if (input.templateId)
        leaves.push(
          joinTemplatePresence(
            input.templateId,
            ctx.auth.user.id,
            signal,
            input.clientId
          )
        );
      const mapChannel = input.mapId ? `presence:${input.mapId}` : undefined;
      const templateChannel = input.templateId
        ? `presence:${templateKey(input.templateId)}`
        : undefined;
      try {
        // Wait until this instance is LISTENing before the first snapshot, so a
        // change committed during the connection window can't be missed. Skips
        // the wait when the listener is already live or in a failed/backoff state.
        await waitForCollectionSyncReady();
        yield {
          channel: null,
          presence: input.mapId ? listPresence(input.mapId) : undefined,
          templatePresence: input.templateId
            ? listTemplatePresence(input.templateId)
            : undefined,
        };
        for await (const { channel, key } of events) {
          const isPresenceChange =
            !!input.mapId && channel === mapChannel;
          const isTemplatePresenceChange =
            !!input.templateId && channel === templateChannel;
          const relevant =
            channel === COLLECTION_RESET_CHANNEL ||
            channel === RefetchChannel.mapList ||
            channel === RefetchChannel.tokenTemplateList ||
            channel === RefetchChannel.tileLibrary ||
            (!input.mapId && channel === RefetchChannel.sessionDiscovery) ||
            isPresenceChange ||
            isTemplatePresenceChange ||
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
              templatePresence: input.templateId
                ? listTemplatePresence(input.templateId)
                : undefined,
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
            templatePresence: isTemplatePresenceChange && input.templateId
              ? listTemplatePresence(input.templateId)
              : undefined,
            key,
          };
        }
      } catch (error) {
        if (!signal?.aborted) throw error;
      } finally {
        for (const leave of leaves) leave();
      }
    }),
  setTemplateEditing: protectedProcedure
    .input(syncSetTemplateEditingSchema)
    .mutation(async ({ ctx, input }) => {
      if (
        !(await getTokenTemplateAccessRole(
          input.templateId,
          ctx.auth.user.id
        ))
      ) {
        throw new TRPCError({ code: 'FORBIDDEN' });
      }
      setTemplateEditingState(
        input.templateId,
        ctx.auth.user.id,
        input.clientId,
        input.editing,
        input.fields
      );
    }),
});
