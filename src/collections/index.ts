import type { CollectionFactoryContext } from '@/collections/_shared/types';
import { createAssetCollection } from '@/collections/asset';
import { createMapCollection } from '@/collections/map';
import { createMapChunkCollection } from '@/collections/map_chunk';
import { createMapEventLogCollection } from '@/collections/map_event_log';
import { createMapFogChunkCollection } from '@/collections/map_fog_chunk';
import { createMapMemberCollection } from '@/collections/map_member';
import { createNoteCollection } from '@/collections/note';
import { createTodoCollection } from '@/collections/todo';
import { createTokenInstanceCollection } from '@/collections/token_instance';
import { createTokenTemplateCollection } from '@/collections/token_template';

export const createCollections = (ctx: CollectionFactoryContext) => {
  const mapMemberByMap = new Map<
    string,
    ReturnType<typeof createMapMemberCollection>
  >();
  const mapChunkByMap = new Map<
    string,
    ReturnType<typeof createMapChunkCollection>
  >();
  const mapFogChunkByMap = new Map<
    string,
    ReturnType<typeof createMapFogChunkCollection>
  >();
  const tokenInstanceByMap = new Map<
    string,
    ReturnType<typeof createTokenInstanceCollection>
  >();
  const noteByMap = new Map<string, ReturnType<typeof createNoteCollection>>();
  const mapEventLogByMap = new Map<
    string,
    ReturnType<typeof createMapEventLogCollection>
  >();

  return {
    todo: createTodoCollection(ctx),
    map: createMapCollection(ctx),
    asset: createAssetCollection(ctx),
    tokenTemplate: createTokenTemplateCollection(ctx),
    mapMember: {
      forMap: (mapId: string) => {
        const existing = mapMemberByMap.get(mapId);
        if (existing) {
          return existing;
        }

        const collection = createMapMemberCollection(ctx, { mapId });
        mapMemberByMap.set(mapId, collection);
        return collection;
      },
    },
    mapChunk: {
      forMap: (mapId: string) => {
        const existing = mapChunkByMap.get(mapId);
        if (existing) {
          return existing;
        }

        const collection = createMapChunkCollection(ctx, { mapId });
        mapChunkByMap.set(mapId, collection);
        return collection;
      },
    },
    mapFogChunk: {
      forMap: (mapId: string) => {
        const existing = mapFogChunkByMap.get(mapId);
        if (existing) {
          return existing;
        }

        const collection = createMapFogChunkCollection(ctx, { mapId });
        mapFogChunkByMap.set(mapId, collection);
        return collection;
      },
    },
    tokenInstance: {
      forMap: (mapId: string) => {
        const existing = tokenInstanceByMap.get(mapId);
        if (existing) {
          return existing;
        }

        const collection = createTokenInstanceCollection(ctx, { mapId });
        tokenInstanceByMap.set(mapId, collection);
        return collection;
      },
    },
    note: {
      forMap: (mapId: string) => {
        const existing = noteByMap.get(mapId);
        if (existing) {
          return existing;
        }

        const collection = createNoteCollection(ctx, { mapId });
        noteByMap.set(mapId, collection);
        return collection;
      },
    },
    mapEventLog: {
      forMap: (mapId: string, limit?: number) => {
        const cacheKey = `${mapId}:${limit ?? 200}`;
        const existing = mapEventLogByMap.get(cacheKey);
        if (existing) {
          return existing;
        }

        const collection = createMapEventLogCollection(ctx, { mapId, limit });
        mapEventLogByMap.set(cacheKey, collection);
        return collection;
      },
    },
  };
};

export type AppCollections = ReturnType<typeof createCollections>;
