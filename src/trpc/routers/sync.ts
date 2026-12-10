import { TRPCError } from '@trpc/server';

import {
  getMapAccessRole,
  getTokenTemplateAccess,
  getTokenTemplateAccessRole,
} from '@/db/access';
import {
  COLLECTION_RESET_CHANNEL,
  collectionChanges,
} from '@/server/collection-sync';
import { waitForCollectionSyncReady } from '@/server/collection-sync-listener';
import {
  getTemplateLock,
  joinPresence,
  joinTemplatePresence,
  listPresence,
  listTemplatePresence,
  presenceChannel,
  setTemplateEditingState,
  templateKey,
} from '@/server/presence';
import {
  getRefetchMapId,
  isGlobalRefetchChannel,
  RefetchChannel,
} from '@/utils/refetch-channels';
import {
  syncListenInputSchema,
  syncSetTemplateEditingSchema,
} from '@/utils/schemas/presence/validation';

import { protectedProcedure, router } from '../init';

export const syncRouter = router({
  /**
   * Send invalidations, never row contents: clients re-read through authorized
   * queries; an optional key identifies one row. A null channel requests a full
   * refresh on connect or listener reset.
   * Optional map/template IDs require access and register presence; map events
   * are scoped to the selected map and GM-only channels require owner/GM access.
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
        !(await getTokenTemplateAccessRole(input.templateId, ctx.auth.user.id))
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
      const mapChannel = input.mapId ? presenceChannel(input.mapId) : undefined;
      const templateChannel = input.templateId
        ? presenceChannel(templateKey(input.templateId))
        : undefined;
      try {
        // Close the initial LISTEN race when possible; reconnection also sends a reset.
        await waitForCollectionSyncReady();
        // Access may have changed while waiting for LISTEN to become ready.
        if (
          (input.mapId &&
            !(await getMapAccessRole(input.mapId, ctx.auth.user.id))) ||
          (input.templateId &&
            !(await getTokenTemplateAccessRole(
              input.templateId,
              ctx.auth.user.id
            )))
        )
          throw new TRPCError({ code: 'FORBIDDEN' });
        yield {
          channel: null,
          presence: input.mapId ? listPresence(input.mapId) : undefined,
          templatePresence: input.templateId
            ? listTemplatePresence(input.templateId)
            : undefined,
        };
        for await (const { channel, key } of events) {
          const isPresenceChange = !!input.mapId && channel === mapChannel;
          const isTemplatePresenceChange =
            !!input.templateId && channel === templateChannel;
          const relevant =
            channel === COLLECTION_RESET_CHANNEL ||
            (isGlobalRefetchChannel(channel) &&
              (!input.mapId || channel !== RefetchChannel.sessionDiscovery)) ||
            isPresenceChange ||
            isTemplatePresenceChange ||
            (input.mapId && getRefetchMapId(channel) === input.mapId);
          if (!relevant) continue;
          const role = input.mapId
            ? await getMapAccessRole(input.mapId, ctx.auth.user.id)
            : null;
          if (input.mapId && !role) throw new TRPCError({ code: 'FORBIDDEN' });
          if (input.templateId) {
            const templateRole = await getTokenTemplateAccessRole(
              input.templateId,
              ctx.auth.user.id
            );
            if (!templateRole) throw new TRPCError({ code: 'FORBIDDEN' });
            if (templateRole === 'viewer')
              setTemplateEditingState(
                input.templateId,
                ctx.auth.user.id,
                input.clientId,
                false,
                []
              );
          }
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
            templatePresence:
              isTemplatePresenceChange && input.templateId
                ? listTemplatePresence(input.templateId)
                : undefined,
            key: channel === RefetchChannel.tokenTemplateList ? undefined : key,
          };
        }
      } catch (error) {
        if (!signal?.aborted) throw error;
      } finally {
        await events.close();
        for (const leave of leaves) leave();
      }
    }),
  setTemplateEditing: protectedProcedure
    .meta({
      openapi: {
        tags: ['Sync'],
        method: 'POST',
        path: '/sync/set-template-editing',
      },
    })
    .input(syncSetTemplateEditingSchema)
    .mutation(async ({ ctx, input }) => {
      const access = await getTokenTemplateAccess(
        input.templateId,
        ctx.auth.user.id
      );
      if (!access || (input.editing && access.role === 'viewer')) {
        throw new TRPCError({ code: 'FORBIDDEN' });
      }
      if (
        input.editing &&
        ((input.expectedVersion !== undefined &&
          input.expectedVersion !== access.version) ||
          getTemplateLock(input.templateId, ctx.auth.user.id))
      ) {
        throw new TRPCError({ code: 'CONFLICT' });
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
