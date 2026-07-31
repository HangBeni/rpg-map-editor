import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, asc, count, desc, eq, ilike, or } from 'drizzle-orm';
import z from 'zod';

import { db } from '@/db';
import { getMapAccessRole } from '@/db/access';
import { map, mapChunk, mapChunkColumnsWithoutMapId } from '@/db/schema';
import { getSizeDimensions } from '@/db/schemas/map/size/validation';
import { mapUpsertSchema } from '@/db/schemas/map/validation';
import {
  type MapTableSortColumn,
  mapListInputSchema,
} from '@/utils/schemas/browsing';

import { protectedProcedure, router } from '../init';

const sortableMapColumns = {
  id: map.id,
  name: map.name,
  width: map.width,
  height: map.height,
  chunkSize: map.chunkSize,
  public: map.public,
  createdAt: map.createdAt,
  updatedAt: map.updatedAt,
} satisfies Record<MapTableSortColumn, (typeof map)[MapTableSortColumn]>;

export const mapRouter = router({
  list: protectedProcedure
    .input(mapListInputSchema)
    .query(async ({ ctx: { auth }, input }) => {
      const cursor = input.cursor ?? 0;
      const trimmedSearch = input.search.trim();
      const searchPattern = `%${trimmedSearch}%`;
      const accessibleMaps = or(
        eq(map.public, true),
        eq(map.ownerId, auth.user.id)
      );
      const where = and(
        accessibleMaps,
        trimmedSearch
          ? or(ilike(map.name, searchPattern), ilike(map.id, searchPattern))
          : undefined
      );
      const orderBy = input.sorting.map((sortingRule) => {
        const column = sortableMapColumns[sortingRule.id];
        return sortingRule.desc ? desc(column) : asc(column);
      });

      orderBy.push(desc(map.updatedAt), asc(map.id));

      const [total] = await db
        .select({ totalRowCount: count() })
        .from(map)
        .where(where);

      const data = await db
        .select()
        .from(map)
        .where(where)
        .orderBy(...orderBy)
        .limit(input.limit)
        .offset(cursor);

      const totalRowCount = Number(total?.totalRowCount ?? 0);
      const nextCursor =
        cursor + data.length < totalRowCount ? cursor + data.length : undefined;

      return {
        data,
        nextCursor,
        meta: {
          totalRowCount,
        },
      };
    }),
  getMapById: protectedProcedure
    .input(z.string().nullish())
    .query(async ({ input, ctx: { auth, i18n } }) => {
      if (!input) {
        return;
      }
      const [selectedMap] = await db
        .select()
        .from(map)
        .where(eq(map.id, input));

      const mapChunks = await db
        .select(mapChunkColumnsWithoutMapId)
        .from(mapChunk)
        .where(eq(mapChunk.mapId, input));

      if (selectedMap) {
        const accessRole = await getMapAccessRole(input, auth.user.id);
        if (!accessRole) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: i18n.t(msg`You do not have access to this map`),
          });
        }
        return { ...selectedMap, accessRole, chunks: mapChunks };
      }

      if (!selectedMap) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Map with id ${input} not found`),
        });
      }
    }),
  insert: protectedProcedure
    .input(mapUpsertSchema)
    .mutation(async ({ input, ctx }) => {
      const { chunkSize, height, width } = getSizeDimensions(input.size);
      const [modified] = await db
        .insert(map)
        .values({
          id: input.id,
          name: input.name,
          ownerId: ctx.auth.user.id,
          width,
          height,
          chunkSize,
        })
        .onConflictDoUpdate({
          target: map.id,
          set: {
            name: input.name,
            width,
            height,
            chunkSize,
          },
        })
        .returning({ id: map.id });
      if (!modified) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: ctx.i18n.t(
            msg`Failed to insert or update the map, ${input.id ? `${input.name} - ${input.id}` : `new map ${input.name}`}`
          ),
        });
      }
      return modified.id;
    }),
});
