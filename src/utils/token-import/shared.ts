import type {
  TokenTemplateInventoryItem,
  TokenTemplateMetadata,
} from '@/db/schemas/token-template/metadata/validation';
import {
  createCustomGroup,
  createCustomGroupItem,
  createInventoryItem,
} from '@/utils/token-template';

export type ImportRecord = Record<string, unknown>;

type ImportPortrait = {
  portraitData?: string;
  linkedPortraitUrl?: string;
};

export type ImportedTokenTemplate = ImportPortrait & {
  name: string;
  description: string | null;
  itemQuantity?: number;
  inventoryPortraits?: Partial<Record<number, ImportPortrait>>;
  metadata: Pick<
    TokenTemplateMetadata,
    | 'type'
    | 'gridSize'
    | 'stepCount'
    | 'movementUnit'
    | 'inventory'
    | 'abilities'
    | 'customGroups'
    | 'extras'
  >;
};

export function toImportedInventoryItem(
  template: ImportedTokenTemplate,
  order: number
): TokenTemplateInventoryItem {
  const stats = template.metadata.customGroups.flatMap((group) =>
    group.items
      .filter(({ key }) => key !== 'Quantity')
      .map(({ key, value }) => `${key}: ${value}`)
  );
  return {
    ...createInventoryItem(order),
    name: template.name,
    quantity: template.itemQuantity ?? 1,
    notes: [template.description, stats.join('\n')]
      .filter((text) => !!text)
      .join('\n\n'),
  };
}

export const abilityScores = [
  ['str', 'Strength'],
  ['dex', 'Dexterity'],
  ['con', 'Constitution'],
  ['int', 'Intelligence'],
  ['wis', 'Wisdom'],
  ['cha', 'Charisma'],
] as const;

export function asRecord(value: unknown): ImportRecord | undefined {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as ImportRecord;
  }
}

export function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function readImportPortrait(record: ImportRecord): ImportPortrait {
  const token = asRecord(record.prototypeToken) ?? asRecord(record.token);
  for (const candidate of [
    asRecord(token?.texture)?.src,
    record.tokenUrl,
    asRecord(record.tokenHref)?.url,
    record.img,
    record.image,
  ]) {
    if (typeof candidate !== 'string') continue;
    if (
      /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(
        candidate
      )
    ) {
      return { portraitData: candidate };
    }
    if (/^https:\/\//i.test(candidate) && URL.canParse(candidate)) {
      const url = new URL(candidate);
      if (url.protocol === 'https:' && !url.username && !url.password) {
        return { linkedPortraitUrl: url.href };
      }
    }
  }
  return {};
}

export function importText(value: unknown): string {
  return typeof value === 'string'
    ? value.toWellFormed().replaceAll('\0', '').trim()
    : '';
}

export function statText(value: unknown): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? String(value)
    : importText(value);
}

export function movementStepCount(value: unknown, unit: unknown = 'ft') {
  const [match, distance, explicitUnit] =
    /^(\d+(?:\.\d+)?)\s*(ft\.?|feet|m\.?|meters?|metres?)?$/i.exec(
      statText(value)
    ) ?? [];
  if (!match) return undefined;
  const units = (explicitUnit ?? importText(unit)).toLowerCase();
  const cellSize = /^(m\.?|meters?|metres?)$/.test(units)
    ? 1.5
    : /^(ft\.?|feet)$/.test(units)
      ? 5
      : undefined;
  const steps = cellSize && Math.floor(Number(distance) / cellSize);
  return steps !== undefined && Number.isSafeInteger(steps) ? steps : undefined;
}

export function newImportedTemplate(
  name: string,
  type: TokenTemplateMetadata['type'],
  description?: string
): ImportedTokenTemplate {
  return {
    name,
    description: importText(description) || null,
    metadata: {
      type,
      gridSize: 1,
      inventory: [],
      abilities: [],
      customGroups: [],
      extras: { notes: '', tags: [] },
    },
  };
}

export function addImportStats(
  template: ImportedTokenTemplate,
  stats: ReadonlyArray<readonly [string, string]>
): void {
  const { customGroups } = template.metadata;
  const group = createCustomGroup(customGroups.length);
  for (const [key, value] of stats) {
    const text = importText(value);
    if (!text) continue;
    group.items.push({
      ...createCustomGroupItem(group.items.length),
      key,
      value: text,
    });
  }
  if (group.items.length) customGroups.push({ ...group, name: '5e Stats' });
}
