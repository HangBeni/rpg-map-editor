import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';

import { auth } from '@/auth';
import { db } from '@/db';
import { asset, tileDefinition } from '@/db/schema';
import { getObject, getS3Key } from '@/storage/minio';

export const getComplexTile = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ id: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const session = await auth.api.getSession({
      headers: getRequest().headers,
    });
    if (!session) throw new Error('You must be signed in');
    const [tile] = await db
      .select()
      .from(tileDefinition)
      .where(
        and(
          eq(tileDefinition.id, data.id),
          eq(tileDefinition.createdBy, session.user.id)
        )
      );
    if (
      !tile ||
      (!tile.complexLayout && tile.width === 1 && tile.height === 1)
    ) {
      throw new Error('Complex tile not found');
    }
    if (tile.complexLayout) {
      const layers: ((typeof tile.complexLayout)[number] & {
        base64: string;
      })[] = [];
      for (const layer of tile.complexLayout) {
        const body = await getObject(layer.key);
        layers.push({
          ...layer,
          base64: body.toString('base64'),
        });
      }
      return { name: tile.name, category: tile.category, layers };
    }
    if (!tile.assetId) throw new Error('Complex tile image not found');
    const [source] = await db
      .select()
      .from(asset)
      .where(eq(asset.id, tile.assetId));
    const key = source && getS3Key(source.url);
    if (!key) throw new Error('Complex tile image not found');
    return {
      name: tile.name,
      category: tile.category,
      layers: [
        {
          x: 0,
          y: 0,
          width: tile.width,
          height: tile.height,
          rotation: 0 as const,
          key,
          name: `${tile.name}.png`,
          mimeType: source.mimeType ?? 'image/png',
          base64: (await getObject(key)).toString('base64'),
        },
      ],
    };
  });
