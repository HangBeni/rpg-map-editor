import type { I18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { createHash } from 'node:crypto';

import type { mapChunk } from '@/db/schema';
import {
  MAX_BUILD_REGION_CELLS,
  MAX_BUILD_REGIONS,
  type BuildRegion,
} from '@/db/schemas/map-build-plan/validation';

export function suggestBuildRegions(
  chunks: (typeof mapChunk.$inferSelect)[],
  selected: { chunkSize: number },
  i18n: I18n
) {
  const groups = new Map<
    string,
    Map<string, { x: number; y: number; name: string }>
  >();
  let count = 0,
    unsupported = 0;
  for (const chunk of chunks)
    for (const [key, value] of Object.entries(chunk.tiles)) {
      if (++count > 100000)
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: i18n.t(
            msg`Map exceeds the 100,000-cell suggestion limit. Outline regions manually.`
          ),
        });
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        unsupported++;
        continue;
      }
      const cell = value as Record<string, unknown>,
        local = key.split(/[,|:]/).map(Number);
      if (local.length !== 2 || !local.every(Number.isInteger)) {
        unsupported++;
        continue;
      }
      const category =
        typeof cell.category === 'string' ? cell.category.toLowerCase() : '';
      const name =
        typeof cell.name === 'string' ? cell.name : category || 'Unclassified';
      const label = `${category} ${name}`.toLowerCase();
      const cls = /water|lake|river|víz|viz|(^|\s)tó(\s|$)|folyó/.test(label)
        ? 'water'
        : /house|building|ház|haz|épület|epulet/.test(label)
          ? 'building'
          : /corridor|hallway|folyosó|folyoso/.test(label)
            ? 'area'
            : /bed|furniture|ágy|agy|bútor/.test(label)
              ? 'furniture'
              : /wall|brick|fal|tégla|tegla|door|ajtó/.test(label)
                ? 'walls'
                : null;
      if (!cls) {
        unsupported++;
        continue;
      }
      const x = chunk.chunkX * selected.chunkSize + local[0]!,
        y = chunk.chunkY * selected.chunkSize + local[1]!;
      const groupKey = `${chunk.layer}:${cls}:${cls === 'walls' ? 'House' : cls === 'water' ? 'Water' : name}`;
      const group = groups.get(groupKey) ?? new Map();
      group.set(`${x}:${y}`, { x, y, name });
      groups.set(groupKey, group);
    }
  const regions: BuildRegion[] = [];
  for (const [groupKey, group] of groups)
    while (group.size) {
      const first = group.keys().next().value!;
      const queue = [first],
        cells: string[] = [];
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
      for (let i = 0; i < queue.length; i++) {
        const key = queue[i]!,
          cell = group.get(key);
        if (!cell) continue;
        group.delete(key);
        cells.push(key);
        minX = Math.min(minX, cell.x);
        minY = Math.min(minY, cell.y);
        maxX = Math.max(maxX, cell.x);
        maxY = Math.max(maxY, cell.y);
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const next = `${cell.x + dx!}:${cell.y + dy!}`;
          if (group.has(next)) queue.push(next);
        }
      }
      if (
        cells.length > MAX_BUILD_REGION_CELLS ||
        regions.length >= MAX_BUILD_REGIONS
      )
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: i18n.t(
            msg`Suggestion regions exceed limits. Outline manually.`
          ),
        });
      const source = createHash('sha256')
        .update(groupKey + cells.sort().join(','))
        .digest('hex');
      const isWalls = groupKey.includes(':walls:');
      if (isWalls) {
        const w = maxX - minX + 1,
          h = maxY - minY + 1;
        const sides = [
          cells.filter((c) => Number(c.split(':')[0]) === minX).length >= h / 2,
          cells.filter((c) => Number(c.split(':')[0]) === maxX).length >= h / 2,
          cells.filter((c) => Number(c.split(':')[1]) === minY).length >= w / 2,
          cells.filter((c) => Number(c.split(':')[1]) === maxY).length >= w / 2,
        ].filter((side) => !!side).length;
        if (w < 3 || h < 3 || sides < 3) {
          unsupported += cells.length;
          continue;
        }
      }
      regions.push({
        id: source,
        source,
        name: isWalls
          ? i18n.t(msg`House`)
          : groupKey.includes(':water:')
            ? i18n.t(msg`Water`)
            : groupKey.split(':').slice(2).join(':'),
        shape: groupKey.includes(':area:')
          ? 'area'
          : groupKey.includes(':water:')
            ? 'outline'
            : 'box',
        disposition: 'review',
        reason: isWalls
          ? i18n.t(
              msg`House inferred from surrounding wall tiles. Review openings and footprint.`
            )
          : groupKey.includes(':furniture:')
            ? i18n.t(`Furniture: excluded by default; include if needed.`)
            : i18n.t(
                `Category-based suggestion. Review outline and touching features.`
              ),
        x: minX,
        y: minY,
        width: maxX - minX + 1,
        length: maxY - minY + 1,
        height: null,
        cells,
      });
    }
  return { regions, unsupported };
}
