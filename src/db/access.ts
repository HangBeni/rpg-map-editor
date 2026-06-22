import { and, eq, isNotNull, or } from 'drizzle-orm';

import { db } from '@/db';
import { map, mapMember } from '@/db/schema';

export const hasMapAccess = async (mapId: string, userId: string) => {
  const rows = await db
    .select({ id: map.id })
    .from(map)
    .leftJoin(
      mapMember,
      and(eq(mapMember.mapId, map.id), eq(mapMember.userId, userId))
    )
    .where(
      and(
        eq(map.id, mapId),
        or(
          eq(map.public, true),
          eq(map.ownerId, userId),
          isNotNull(mapMember.userId)
        )
      )
    )
    .limit(1);

  return rows.length > 0;
};

export const hasMapWriteAccess = async (mapId: string, userId: string) => {
  const rows = await db
    .select({ id: map.id })
    .from(map)
    .leftJoin(
      mapMember,
      and(eq(mapMember.mapId, map.id), eq(mapMember.userId, userId))
    )
    .where(
      and(
        eq(map.id, mapId),
        or(eq(map.ownerId, userId), eq(mapMember.role, 'gm'))
      )
    )
    .limit(1);

  return rows.length > 0;
};

export const isMapOwner = async (mapId: string, userId: string) => {
  const rows = await db
    .select({ id: map.id })
    .from(map)
    .where(and(eq(map.id, mapId), eq(map.ownerId, userId)))
    .limit(1);

  return rows.length > 0;
};
