import { eq, sql } from 'drizzle-orm';

import { db, type DbTransaction } from '@/db';
import {
  asset,
  gmHelperNote,
  gmSessionCue,
  map,
  mapChunk,
  tileDefinition,
  tokenInstance,
  tokenTemplate,
} from '@/db/schema';
import { getS3Key, removeObject } from '@/storage/minio';

export async function isAssetReferenced(tx: DbTransaction, assetId: string) {
  const [
    backgrounds,
    templates,
    tokens,
    tiles,
    paintedCells,
    helperNotes,
    cues,
  ] = await Promise.all([
    tx
      .select({ id: map.id })
      .from(map)
      .where(eq(map.backgroundAssetId, assetId))
      .limit(1),
    tx
      .select({ id: tokenTemplate.id })
      .from(tokenTemplate)
      .where(eq(tokenTemplate.iconAssetId, assetId))
      .limit(1),
    tx
      .select({ id: tokenInstance.id })
      .from(tokenInstance)
      .where(sql`${tokenInstance.metadata}->>'iconAssetId' = ${assetId}`)
      .limit(1),
    tx
      .select({ id: tileDefinition.id })
      .from(tileDefinition)
      .where(eq(tileDefinition.assetId, assetId))
      .limit(1),
    tx
      .select({ mapId: mapChunk.mapId })
      .from(mapChunk)
      .where(sql`EXISTS (
        SELECT 1 FROM jsonb_each(${mapChunk.tiles}) AS cell(key, value)
        WHERE cell.value->>'kind' = 'texture'
          AND cell.value->>'assetId' = ${assetId}
        )`)
      .limit(1),
    tx
      .select({ id: gmHelperNote.id })
      .from(gmHelperNote)
      .where(
        sql`${gmHelperNote.assetId} = ${assetId} OR ${assetId} = ANY(${gmHelperNote.imageAssetIds})`
      )
      .limit(1),
    tx
      .select({ id: gmSessionCue.id })
      .from(gmSessionCue)
      .where(
        sql`${gmSessionCue.assetId} = ${assetId} OR ${assetId} = ANY(${gmSessionCue.imageAssetIds})`
      )
      .limit(1),
  ]);
  return !!(
    backgrounds.length ||
    templates.length ||
    tokens.length ||
    tiles.length ||
    paintedCells.length ||
    helperNotes.length ||
    cues.length
  );
}

export async function removeStoredObject(key: string) {
  try {
    await removeObject(key);
  } catch (error) {
    console.error(`Failed to remove stored object ${key}`, error);
  }
}

export async function removeUnusedComplexTileAsset(assetId: string | null) {
  await removeUnusedAsset(assetId, (key, id) => key === `tiles/${id}.png`);
}

export async function removeUnusedGmHelperAsset(assetId: string | null) {
  await removeUnusedAsset(assetId, (key, id) =>
    key.startsWith(`gm-helpers/${id}.`)
  );
}

async function removeUnusedAsset(
  assetId: string | null,
  removable: (key: string, id: string) => boolean
) {
  if (!assetId) return;
  try {
    const key = await db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(asset)
        .where(eq(asset.id, assetId))
        .for('update');
      const key = row && getS3Key(row.url);
      if (!key || !removable(key, assetId)) return null;
      if (await isAssetReferenced(tx, assetId)) return null;
      await tx.delete(asset).where(eq(asset.id, assetId));
      return key;
    });
    if (key) await removeStoredObject(key);
  } catch (error) {
    console.error(`Failed to remove unused asset ${assetId}`, error);
  }
}
