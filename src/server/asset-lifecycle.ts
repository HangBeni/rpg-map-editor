import { eq, sql } from 'drizzle-orm';

import { db, type DbTransaction } from '@/db';
import { asset } from '@/db/schema';
import { getS3Key, removeObject } from '@/storage/minio';

export async function isAssetReferenced(tx: DbTransaction, assetId: string) {
  const [row] = await tx
    .select({ found: sql`true` })
    .from(
      sql`(
        (SELECT 1 FROM map WHERE background_asset_id = ${assetId} LIMIT 1)
        UNION ALL
        (SELECT 1 FROM token_template WHERE icon_asset_id = ${assetId} LIMIT 1)
        UNION ALL
        (SELECT 1 FROM token_instance WHERE metadata->>'iconAssetId' = ${assetId} LIMIT 1)
        UNION ALL
        (SELECT 1 FROM token_template WHERE metadata->'inventory' @> jsonb_build_array(jsonb_build_object('iconAssetId', ${assetId}::text)) LIMIT 1)
        UNION ALL
        (SELECT 1 FROM token_instance WHERE metadata->'inventory' @> jsonb_build_array(jsonb_build_object('iconAssetId', ${assetId}::text)) LIMIT 1)
        UNION ALL
        (SELECT 1 FROM tile_definition WHERE asset_id = ${assetId} LIMIT 1)
        UNION ALL
        (SELECT 1 FROM map_chunk c WHERE EXISTS (
          SELECT 1 FROM jsonb_each(c.tiles) AS cell(key, value)
          WHERE cell.value->>'kind' = 'texture'
            AND cell.value->>'assetId' = ${assetId}
        ) LIMIT 1)
        UNION ALL
        (SELECT 1 FROM gm_helper_note WHERE asset_id = ${assetId} OR ${assetId} = ANY(image_asset_ids) LIMIT 1)
        UNION ALL
        (SELECT 1 FROM gm_session_cue WHERE asset_id = ${assetId} OR ${assetId} = ANY(image_asset_ids) LIMIT 1)
        UNION ALL
        (SELECT 1 FROM map_build_plan p, jsonb_array_elements(p.pieces) pc
          WHERE pc->>'assetId' = ${assetId} LIMIT 1)
      ) AS refs`
    )
    .limit(1);
  return !!row;
}

export async function removeStoredObject(key: string) {
  try {
    await removeObject(key);
  } catch (error) {
    console.error(`Failed to remove stored object ${key}`, error);
  }
}

export async function removeUnusedComplexTileAsset(assetId: string | null) {
  await removeUnusedAsset(
    assetId,
    (key, id) =>
      key.startsWith(`tiles/${id}.`) || key.startsWith(`tiles/${id}/`)
  );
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
