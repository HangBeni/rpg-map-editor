import { t } from '@lingui/core/macro';

import type { MapWithChunks } from '@/db/schemas/map/validation';
import { tileRegionSchema } from '@/db/schemas/tile-definition/validation';

import type { ParsedCell } from './editor-types';

const FALLBACK_COLORS = [
  '#4f8f5d',
  '#a47a42',
  '#d7c16f',
  '#7b7f86',
  '#4d86b8',
  '#c4684b',
  '#7b61c9',
  '#2fa876',
];

export function getTileTextColor(color: string) {
  const red = Number.parseInt(color.slice(1, 3), 16);
  const green = Number.parseInt(color.slice(3, 5), 16);
  const blue = Number.parseInt(color.slice(5, 7), 16);
  return (red * 299 + green * 587 + blue * 114) / 1000 > 155
    ? '#111827'
    : '#ffffff';
}

function parseCellKey(key: string) {
  const parts = key.split(/[,|:]/).map((part) => Number.parseInt(part, 10));
  const [x, y] = parts;
  if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
  return { x: x as number, y: y as number };
}

function getStringField(
  value: unknown,
  fields: readonly string[]
): string | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const record = value as Record<string, unknown>;
  for (const field of fields) {
    const raw = record[field];
    if (typeof raw === 'string' && raw.trim()) return raw;
  }
}

function getTileLabel(value: unknown, fallback: string) {
  if (typeof value === 'string' && value.trim()) return value;
  return (
    getStringField(value, ['name', 'label', 'title', 'type', 'id']) ?? fallback
  );
}

function getTileCategory(value: unknown, fallback: string) {
  return (
    getStringField(value, ['category', 'group', 'kind', 'collection']) ??
    fallback
  ).toLowerCase();
}

function getTileColor(value: unknown, label: string) {
  const color = getStringField(value, ['color', 'hex', 'backgroundColor']);
  if (color) return color;
  let hash = 0;
  for (const char of label) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length] ?? '#4f8f5d';
}

function getTileCharacter(value: unknown): string | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const record = value as Record<string, unknown>;
  return record.kind === 'character' && typeof record.character === 'string'
    ? record.character
    : undefined;
}

function getTileAssetId(value: unknown): string | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const record = value as Record<string, unknown>;
  return record.kind === 'texture' && typeof record.assetId === 'string'
    ? record.assetId
    : undefined;
}

function getTileRegion(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const region = (value as Record<string, unknown>).region;
  if (!region) return;
  const parsed = tileRegionSchema.safeParse(region);
  return parsed.success ? parsed.data : undefined;
}

function getTileRotation(value: unknown): 0 | 90 | 180 | 270 | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const rotation = (value as Record<string, unknown>).rotation;
  if (rotation === 0 || rotation === 90 || rotation === 180 || rotation === 270)
    return rotation;
}

export function getTileCells(
  map: MapWithChunks | undefined,
  uncategorized: string
) {
  if (!map) return [];

  return map.chunks.flatMap((chunk) =>
    Object.entries(chunk.tiles).flatMap(([key, value]) => {
      const position = parseCellKey(key);
      if (!position) return [];

      return {
        key: `${chunk.chunkX}:${chunk.chunkY}:${chunk.layer}:${key}`,
        x: chunk.chunkX * map.chunkSize + position.x,
        y: chunk.chunkY * map.chunkSize + position.y,
        layer: chunk.layer,
        label: getTileLabel(value, key),
        category: getTileCategory(value, uncategorized),
        color: getTileColor(value, getTileLabel(value, key)),
        assetId: getTileAssetId(value),
        region: getTileRegion(value),
        rotation: getTileRotation(value),
        character: getTileCharacter(value),
        value,
      } satisfies ParsedCell;
    })
  );
}

export function getTileCategoryLabel(category: string) {
  switch (category.toLowerCase()) {
    case 'terrain':
      return t`Terrain`;
    case 'structures':
      return t`Structures`;
    case 'nature':
      return t`Nature`;
    case 'roads':
      return t`Roads`;
    case 'water':
      return t`Water`;
    case 'decor':
      return t`Decor`;
    default:
      return category;
  }
}
