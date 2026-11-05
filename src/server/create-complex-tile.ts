import { msg } from '@lingui/core/macro';
import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { and, eq } from 'drizzle-orm';
import sharp, { type OverlayOptions } from 'sharp';
import { ulid } from 'ulidx';
import { z } from 'zod';

import { auth } from '@/auth';
import { db } from '@/db';
import { asset, tileDefinition } from '@/db/schema';
import { complexTileSchema } from '@/db/schemas/tile-definition/validation';
import {
  removeStoredObject,
  removeUnusedComplexTileAsset,
} from '@/server/asset-lifecycle';
import {
  formatS3Url,
  getPresignedUrl,
  getS3Key,
  putObject,
} from '@/storage/minio';
import { getComplexTileBounds } from '@/utils/complex-tile';
import { getI18n } from '@/utils/lingui/i18n.server';

const PIXELS_PER_CELL = 128;
const saveComplexTileSchema = complexTileSchema.extend({
  id: z.string().optional(),
});

export const createComplexTile = createServerFn({ method: 'POST' })
  .validator((data: unknown) => {
    if (!(data instanceof FormData)) throw new Error('Expected FormData');
    const layout = data.get('layout');
    if (typeof layout !== 'string') throw new Error('Missing layout');
    const input = saveComplexTileSchema.parse(JSON.parse(layout));
    const files = data.getAll('files');
    if (
      files.length !== input.layers.length ||
      !files.every((file) => file instanceof File)
    ) {
      throw new Error('Each layer must have an image');
    }
    if (
      files.some((file) => file.size > 8 * 1024 * 1024) ||
      files.reduce((total, file) => total + file.size, 0) > 32 * 1024 * 1024
    ) {
      throw new Error('Images must be at most 8 MB each and 32 MB in total');
    }
    return { ...input, files };
  })
  .handler(async ({ data }) => {
    const request = getRequest();
    const i18n = getI18n(request);
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session)
      throw new Error(i18n.t(msg`You must be signed in to upload assets`));
    let existing: typeof tileDefinition.$inferSelect | undefined;
    if (data.id) {
      [existing] = await db
        .select()
        .from(tileDefinition)
        .where(
          and(
            eq(tileDefinition.id, data.id),
            eq(tileDefinition.createdBy, session.user.id)
          )
        );
      if (
        !existing ||
        (!existing.complexLayout &&
          existing.width === 1 &&
          existing.height === 1)
      ) {
        throw new Error('Complex tile not found');
      }
    }
    const bounds = getComplexTileBounds(data.layers);
    const overlays: OverlayOptions[] = [];
    let assetId: string;
    if (data.id && existing?.assetId) {
      assetId = existing.assetId;
    } else {
      assetId = ulid();
    }
    const revision = ulid();
    const sources: Array<{ key: string; body: Buffer; mimeType: string }> = [];
    // Decode sequentially to bound peak memory for multi-file uploads.
    for (const [index, layer] of data.layers.entries()) {
      const file = data.files[index]!;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        throw new Error(
          i18n.t(msg`Only JPEG, PNG, and WebP images are supported`)
        );
      }
      const body = Buffer.from(await file.arrayBuffer());
      sources.push({
        key: `tiles/${assetId}/${revision}/layers/${index}`,
        body,
        mimeType: file.type,
      });
      const image = sharp(body, { limitInputPixels: 4096 * 4096 });
      const metadata = await image.metadata();
      if (
        !metadata.width ||
        !metadata.height ||
        metadata.width > 4096 ||
        metadata.height > 4096 ||
        !['jpeg', 'png', 'webp'].includes(metadata.format ?? '') ||
        (metadata.pages ?? 1) > 1
      ) {
        throw new Error(
          i18n.t(
            msg`Use a static JPEG, PNG, or WebP image up to 4096 × 4096 pixels`
          )
        );
      }
      overlays.push({
        input: await image
          .rotate()
          .rotate(layer.rotation)
          .resize(
            layer.width * PIXELS_PER_CELL,
            layer.height * PIXELS_PER_CELL,
            { fit: 'fill' }
          )
          .png()
          .toBuffer(),
        left: (layer.x - bounds.x) * PIXELS_PER_CELL,
        top: (layer.y - bounds.y) * PIXELS_PER_CELL,
      });
    }
    const output = await sharp({
      create: {
        width: bounds.width * PIXELS_PER_CELL,
        height: bounds.height * PIXELS_PER_CELL,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite(overlays)
      .webp({ quality: 90 })
      .toBuffer();
    const key = `tiles/${assetId}/${revision}/preview.webp`;
    const uploadedKeys: string[] = [];
    let created: {
      width: number;
      height: number;
      id: string;
      createdAt: Date;
      updatedAt: Date;
      name: string;
      character: string | null;
      createdBy: string;
      color: string;
      category: string;
      assetId: string | null;
      complexLayout:
        | {
            x: number;
            y: number;
            width: number;
            height: number;
            rotation: 0 | 90 | 180 | 270;
            key: string;
            name: string;
            mimeType: string;
          }[]
        | null;
    };
    let previewUrl;
    let replacedLayerKeys: string[] = [];
    let replacedAssetId: string | null = null;
    let replacedPreviewKey: string | null = null;
    try {
      // Resolve the preview before committing so URL failures cannot report a saved tile as failed.
      previewUrl = await getPresignedUrl(key);
      await putObject(key, output, 'image/webp');
      uploadedKeys.push(key);
      for (const source of sources) {
        await putObject(source.key, source.body, source.mimeType);
        uploadedKeys.push(source.key);
      }
      const complexLayout = data.layers.map((layer, index) => ({
        ...layer,
        key: sources[index]!.key,
        name: data.files[index]!.name,
        mimeType: data.files[index]!.type,
      }));
      const saved = await db.transaction(async (tx) => {
        let previousLayerKeys: string[] = [];
        let previousAssetId: string | null = null;
        if (data.id) {
          const [previous] = await tx
            .select({
              assetId: tileDefinition.assetId,
              complexLayout: tileDefinition.complexLayout,
            })
            .from(tileDefinition)
            .where(
              and(
                eq(tileDefinition.id, data.id),
                eq(tileDefinition.createdBy, session.user.id)
              )
            )
            .for('update');
          if (!previous) throw new Error('Complex tile not found');
          previousLayerKeys =
            previous.complexLayout?.map((layer) => layer.key) ?? [];
          previousAssetId = previous.assetId;
        }
        let previousPreviewKey: string | null = null;
        if (data.id && previousAssetId) {
          const [previousAsset] = await tx
            .select({ url: asset.url })
            .from(asset)
            .where(eq(asset.id, previousAssetId));
          previousPreviewKey = previousAsset
            ? getS3Key(previousAsset.url)
            : null;
          await tx
            .update(asset)
            .set({
              url: formatS3Url(key),
              mimeType: 'image/webp',
            })
            .where(eq(asset.id, assetId));
        } else {
          await tx.insert(asset).values({
            id: assetId,
            type: 'image',
            url: formatS3Url(key),
            mimeType: 'image/webp',
            createdBy: session.user.id,
          });
        }
        const [tile] = data.id
          ? await tx
              .update(tileDefinition)
              .set({
                name: data.name,
                category: data.category,
                assetId,
                width: bounds.width,
                height: bounds.height,
                complexLayout,
              })
              .where(
                and(
                  eq(tileDefinition.id, data.id),
                  eq(tileDefinition.createdBy, session.user.id)
                )
              )
              .returning()
          : await tx
              .insert(tileDefinition)
              .values({
                name: data.name,
                category: data.category,
                color: '#ffffff',
                assetId,
                width: bounds.width,
                height: bounds.height,
                complexLayout,
                createdBy: session.user.id,
              })
              .returning();
        if (!tile)
          throw new Error(i18n.t(msg`Failed to save the complex tile`));
        return { tile, previousLayerKeys, previousAssetId, previousPreviewKey };
      });
      created = saved.tile;
      replacedLayerKeys = saved.previousLayerKeys;
      replacedAssetId = saved.previousAssetId;
      replacedPreviewKey = saved.previousPreviewKey;
    } catch (error) {
      await Promise.all(uploadedKeys.map(removeStoredObject));
      throw error;
    }
    await Promise.all(
      [
        ...replacedLayerKeys,
        ...(replacedPreviewKey ? [replacedPreviewKey] : []),
      ].map(removeStoredObject)
    );
    if (replacedAssetId && replacedAssetId !== assetId) {
      await removeUnusedComplexTileAsset(replacedAssetId);
    }
    const { complexLayout: _layout, ...savedTile } = created;
    return { ...savedTile, previewUrl, isComplex: true };
  });
