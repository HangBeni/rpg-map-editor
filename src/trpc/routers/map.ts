import { TRPCError } from '@trpc/server';
import { aliasedTable, and, asc, desc, eq, or, sql } from 'drizzle-orm';

import { db } from '@/db';
import {
  map,
  mapDeleteSchema,
  mapInsertSchema,
  mapMember,
  mapUpdateSchema,
  user,
} from '@/db/schema';
import { protectedProcedure, router } from '@/trpc/init';
import { assertMapAccess } from '@/trpc/routers/_shared';

export const mapRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const owner = aliasedTable(user, 'map_owner');

    return await db
      .selectDistinct({
        id: map.id,
        ownerId: map.ownerId,
        ownerName: owner.name,
        name: map.name,
        width: map.width,
        height: map.height,
        chunkSize: map.chunkSize,
        metadata: map.metadata,
        createdAt: map.createdAt,
        updatedAt: map.updatedAt,
        currentUserRole: sql<'owner' | 'gm' | 'player' | 'viewer'>`
          case
            when ${map.ownerId} = ${ctx.auth.user.id} then 'owner'
            else ${mapMember.role}
          end
        `,
        accessType: sql<'owned' | 'shared'>`
          case
            when ${map.ownerId} = ${ctx.auth.user.id} then 'owned'
            else 'shared'
          end
        `,
      })
      .from(map)
      .innerJoin(owner, eq(owner.id, map.ownerId))
      .leftJoin(
        mapMember,
        and(eq(mapMember.mapId, map.id), eq(mapMember.userId, ctx.auth.user.id))
      )
      .where(
        or(
          eq(map.ownerId, ctx.auth.user.id),
          eq(mapMember.userId, ctx.auth.user.id)
        )
      )
      .orderBy(desc(map.updatedAt), asc(map.name));
  }),
  get: protectedProcedure
    .input(mapDeleteSchema)
    .query(async ({ input, ctx }) => {
      await assertMapAccess(input.id, ctx.auth.user.id);
      return await db.query.map.findFirst({
        where: (table, { eq }) => eq(table.id, input.id),
      });
    }),
  post: protectedProcedure
    .input(mapInsertSchema)
    .mutation(async ({ input, ctx }) => {
      const [created] = await db
        .insert(map)
        .values({
          id: input.id,
          ownerId: ctx.auth.user.id,
          name: input.name,
          width: input.width,
          height: input.height,
          chunkSize: input.chunkSize,
          metadata: input.metadata ?? {},
        })
        .returning();

      return created;
    }),
  update: protectedProcedure
    .input(mapUpdateSchema)
    .mutation(async ({ input, ctx }) => {
      const mapRow = await db.query.map.findFirst({
        where: (table, { eq }) => eq(table.id, input.id),
      });

      if (!mapRow || mapRow.ownerId !== ctx.auth.user.id) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Only map owners can update map settings',
        });
      }

      const [updated] = await db
        .update(map)
        .set({
          name: input.name,
          width: input.width,
          height: input.height,
          chunkSize: input.chunkSize,
          metadata: input.metadata,
        })
        .where(eq(map.id, input.id))
        .returning();

      return updated;
    }),
  delete: protectedProcedure
    .input(mapDeleteSchema)
    .mutation(async ({ input, ctx }) => {
      const mapRow = await db.query.map.findFirst({
        where: (table, { eq }) => eq(table.id, input.id),
      });

      if (!mapRow || mapRow.ownerId !== ctx.auth.user.id) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Only map owners can delete maps',
        });
      }

      const [deleted] = await db
        .delete(map)
        .where(eq(map.id, input.id))
        .returning();

      return deleted;
    }),
});
