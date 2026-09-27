import type { MapWithChunks } from '@/db/schemas/map/validation';

import type { ParsedCell, TileCategoryGroup, TileOption } from './editor-types';

export const CATEGORY_ORDER = [
  'terrain',
  'structures',
  'nature',
  'roads',
  'water',
  'decor',
  'tokens',
  'uncategorized',
] as const;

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
      } satisfies ParsedCell;
    })
  );
}

export function getTileOptions(cells: ParsedCell[]) {
  const options = new Map<string, TileOption>();

  for (const cell of cells) {
    const id = `${cell.category}:${cell.label}:${cell.color}`;
    const current = options.get(id);
    if (current) {
      current.count += 1;
      continue;
    }
    options.set(id, {
      id,
      label: cell.label,
      category: cell.category,
      color: cell.color,
      count: 1,
    });
  }

  return [...options.values()].sort((a, b) =>
    `${a.category}:${a.label}`.localeCompare(`${b.category}:${b.label}`)
  );
}

export function getTileCategoryGroups(
  tileOptions: TileOption[],
  search: string
) {
  const normalizedSearch = search.trim().toLowerCase();
  const filteredOptions = tileOptions.filter((option) =>
    option.label.toLowerCase().includes(normalizedSearch)
  );

  const categories = CATEGORY_ORDER.map((category) => ({
    category,
    options: filteredOptions.filter((option) => option.category === category),
  })).filter(({ category, options }) => {
    if (options.length > 0) return true;
    return tileOptions.some((option) => option.category === category);
  });

  const unknownCategories = [
    ...new Set(
      filteredOptions
        .map((option) => option.category)
        .filter(
          (category) =>
            !CATEGORY_ORDER.includes(
              category as (typeof CATEGORY_ORDER)[number]
            )
        )
    ),
  ].map((category) => ({
    category,
    options: filteredOptions.filter((option) => option.category === category),
  }));

  return [...categories, ...unknownCategories] satisfies TileCategoryGroup[];
}
