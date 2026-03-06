import { createCollection } from '@tanstack/db';
import { electricCollectionOptions } from '@tanstack/electric-db-collection';

import { getElectricShapeUrl } from '@/collections/_shared/electric';
import { tokenInstanceKey } from '@/collections/_shared/keys';
import type { CollectionFactoryContext } from '@/collections/_shared/types';
import { tokenInstanceRowSchema } from '@/collections/token_instance/schema';

export const createTokenInstanceCollection = (
  ctx: CollectionFactoryContext,
  input: { mapId: string }
) =>
  createCollection(
    electricCollectionOptions({
      id: `token-instance:${input.mapId}`,
      shapeOptions: {
        url: getElectricShapeUrl(),
        params: {
          table: 'token_instance',
          mapId: input.mapId,
        },
      },
      schema: tokenInstanceRowSchema,
      getKey: (item) => tokenInstanceKey({ id: item.id }),
      onInsert: async ({ transaction }) => {
        const [mutation] = transaction.mutations;
        const result = await ctx.trpcClient.tokenInstance.post.mutate({
          id: mutation.modified.id,
          mapId: mutation.modified.mapId,
          templateId: mutation.modified.templateId,
          nameOverride: mutation.modified.nameOverride ?? undefined,
          posX: mutation.modified.posX,
          posY: mutation.modified.posY,
          rotation: mutation.modified.rotation,
          visibility: mutation.modified.visibility,
          metadata: mutation.modified.metadata,
        });

        return { txid: result.txid };
      },
      onUpdate: async ({ transaction }) => {
        const [mutation] = transaction.mutations;
        const result = await ctx.trpcClient.tokenInstance.update.mutate({
          id: String(mutation.key),
          nameOverride: mutation.modified.nameOverride,
          posX: mutation.modified.posX,
          posY: mutation.modified.posY,
          rotation: mutation.modified.rotation,
          visibility: mutation.modified.visibility,
          version: mutation.modified.version,
          metadata: mutation.modified.metadata,
        });

        return { txid: result.txid };
      },
      onDelete: async ({ transaction }) => {
        const [mutation] = transaction.mutations;
        const result = await ctx.trpcClient.tokenInstance.delete.mutate({
          id: String(mutation.key),
        });

        return { txid: result.txid };
      },
    })
  );

export type TokenInstanceCollection = ReturnType<
  typeof createTokenInstanceCollection
>;
