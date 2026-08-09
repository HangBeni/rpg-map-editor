import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, asc, count, desc, eq, ilike, or } from 'drizzle-orm';
import z from 'zod';

import { db } from '@/db';
import { resolveMapAccessRole } from '@/db/access';
import {
  map,
  mapChunk,
  mapChunkColumnsWithoutMapId,
  mapColumns,
  mapMember,
} from '@/db/schema';
import { getSizeDimensions } from '@/db/schemas/map/size/validation';
import { mapInsertSchema } from '@/db/schemas/map/validation';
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

      const [[total], data] = await Promise.all([
        db.select({ totalRowCount: count() }).from(map).where(where),
        db
          .select()
          .from(map)
          .where(where)
          .orderBy(...orderBy)
          .limit(input.limit)
          .offset(cursor),
      ]);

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
        .select({ mapData: mapColumns, memberRole: mapMember.role })
        .from(map)
        .leftJoin(
          mapMember,
          and(
            eq(mapMember.mapId, map.id),
            eq(mapMember.userId, auth.user.id)
          )
        )
        .where(eq(map.id, input))
        .limit(1);

      if (!selectedMap) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Map with id ${input} not found`),
        });
      }

      const accessRole = resolveMapAccessRole(
        { ...selectedMap.mapData, memberRole: selectedMap.memberRole },
        auth.user.id
      );
      if (!accessRole) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(msg`You do not have access to this map`),
        });
      }

      const mapChunks = await db
        .select(mapChunkColumnsWithoutMapId)
        .from(mapChunk)
        .where(eq(mapChunk.mapId, input));
      return { ...selectedMap.mapData, accessRole, chunks: mapChunks };
    }),
  insert: protectedProcedure
    .input(mapInsertSchema)
    .mutation(async ({ input, ctx }) => {
      const { chunkSize, height, width } = getSizeDimensions(input.size);
      const [created] = await db
        .insert(map)
        .values({
          name: input.name,
          ownerId: ctx.auth.user.id,
          width,
          height,
          chunkSize,
        })
        .returning({ id: map.id });
      if (!created) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: ctx.i18n.t(msg`Failed to create map ${input.name}`),
        });
      }
      return created.id;
    }),
});
