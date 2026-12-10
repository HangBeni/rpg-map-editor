import { i18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { ulid } from 'ulidx';

import type { DbTransaction } from '@/db';
import { resolveMapAccessRole } from '@/db/access';
import {
  map,
  mapMember,
  mapChunk,
  mapFogGroup,
  tokenInstance,
  note,
  gmHelperNote,
  mapBuildPlan,
} from '@/db/schema';
import {
  getInventoryPortraitIds,
  lockInventoryPortraits,
} from '@/server/inventory-portraits';

/** Caller uses a repeatable-read transaction for a coherent snapshot of all content. */
export async function duplicateAsPlayMap(
  tx: DbTransaction,
  sourceMapId: string,
  sessionId: string,
  sessionOrder: number,
  userId: string
) {
  const [source] = await tx
    .select({ map, memberRole: mapMember.role })
    .from(map)
    .leftJoin(
      mapMember,
      and(eq(mapMember.mapId, map.id), eq(mapMember.userId, userId))
    )
    .where(eq(map.id, sourceMapId));
  if (!source)
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: i18n.t(msg`Source map not found`),
    });
  if (source.map.kind !== 'saved')
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: i18n.t(msg`Only saved maps can be copied into a session`),
    });
  const role = resolveMapAccessRole(
    { ...source.map, memberRole: source.memberRole },
    userId
  );
  if (role !== 'owner' && role !== 'gm')
    throw new TRPCError({ code: 'FORBIDDEN' });

  const playId = ulid();
  await tx.insert(map).values({
    ...source.map,
    id: playId,
    kind: 'play',
    sessionId,
    sourceMapId,
    sessionOrder,
    public: false,
    createdAt: undefined,
    updatedAt: undefined,
  });
  const idMap = await copyMapContent(tx, sourceMapId, playId);
  return { playId, idMap };
}

export async function copyMapContent(
  tx: DbTransaction,
  sourceMapId: string,
  playId: string
) {
  const [buildPlan] = await tx
    .select()
    .from(mapBuildPlan)
    .where(eq(mapBuildPlan.mapId, sourceMapId));
  if (buildPlan)
    await tx.insert(mapBuildPlan).values({
      ...buildPlan,
      mapId: playId,
      version: 1,
      regions: buildPlan.regions.map((region) => ({ ...region, id: ulid() })),
      pieces: buildPlan.pieces.map((piece) => ({ ...piece, id: ulid() })),
    });
  const chunks = await tx
    .select()
    .from(mapChunk)
    .where(eq(mapChunk.mapId, sourceMapId));
  const fogGroups = await tx
    .select()
    .from(mapFogGroup)
    .where(eq(mapFogGroup.mapId, sourceMapId));
  for (let offset = 0; offset < fogGroups.length; offset += 500) {
    await tx.insert(mapFogGroup).values(
      fogGroups.slice(offset, offset + 500).map((group) => ({
        ...group,
        id: ulid(),
        mapId: playId,
        revealed: false,
        version: 1,
      }))
    );
  }
  const tokens = await tx
    .select()
    .from(tokenInstance)
    .where(eq(tokenInstance.mapId, sourceMapId));
  // JSON inventory references need the same deletion protection as foreign keys.
  await lockInventoryPortraits(
    tx,
    tokens.flatMap((token) => getInventoryPortraitIds(token.metadata)),
    i18n.t(msg`Asset not found`)
  );
  const notes = await tx.select().from(note).where(eq(note.mapId, sourceMapId));
  const helperNotes = await tx
    .select()
    .from(gmHelperNote)
    .where(eq(gmHelperNote.mapId, sourceMapId));
  const idMap = new Map<string, string>();
  // No cross-token/note foreign keys exist. Asset/template and user IDs stay shared.
  for (const row of [...tokens, ...notes, ...helperNotes])
    idMap.set(row.id, ulid());
  // Bound each insert below PostgreSQL's parameter limit for large saved maps.
  for (let offset = 0; offset < chunks.length; offset += 500) {
    await tx
      .insert(mapChunk)
      .values(
        chunks
          .slice(offset, offset + 500)
          .map((row) => ({ ...row, mapId: playId }))
      );
  }
  for (let offset = 0; offset < tokens.length; offset += 500) {
    await tx.insert(tokenInstance).values(
      tokens.slice(offset, offset + 500).map((row) => ({
        ...row,
        id: idMap.get(row.id)!,
        mapId: playId,
        createdAt: undefined,
        updatedAt: undefined,
      }))
    );
  }
  for (let offset = 0; offset < notes.length; offset += 500) {
    await tx.insert(note).values(
      notes.slice(offset, offset + 500).map((row) => ({
        ...row,
        id: idMap.get(row.id)!,
        mapId: playId,
        createdAt: undefined,
        updatedAt: undefined,
      }))
    );
  }
  for (let offset = 0; offset < helperNotes.length; offset += 500) {
    await tx.insert(gmHelperNote).values(
      helperNotes.slice(offset, offset + 500).map((row) => ({
        ...row,
        id: idMap.get(row.id)!,
        mapId: playId,
        createdAt: undefined,
        updatedAt: undefined,
        revision: 1,
      }))
    );
  }
  return idMap;
}
