import { readFiveToolsRecord } from './five-tools';
import { readFoundryRecord } from './foundry';
import { asRecord, type ImportedTokenTemplate } from './shared';
import { readSrdRecord } from './srd';

export { toImportedInventoryItem } from './shared';

export const MAX_TOKEN_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_TOKEN_IMPORT_TEMPLATES = 250;

const fiveToolsGroups = {
  monster: 'monster',
  creature: 'monster',
  item: 'item',
  baseitem: 'item',
  baseItem: 'item',
} as const;

type FiveToolsKind = (typeof fiveToolsGroups)[keyof typeof fiveToolsGroups];

type TokenImportResult =
  | { ok: true; templates: ImportedTokenTemplate[]; skipped: number }
  | {
      ok: false;
      error: 'invalid-json' | 'unsupported' | 'too-large' | 'too-many';
    };

function* importRecords(
  data: unknown
): Generator<{ value: unknown; kind?: FiveToolsKind }> {
  for (const value of Array.isArray(data) ? data : [data]) {
    const record = asRecord(value);
    let hasGroup = false;
    for (const [key, kind] of Object.entries(fiveToolsGroups)) {
      const entries = record?.[key];
      if (!Array.isArray(entries)) continue;
      hasGroup = true;
      for (const entry of entries) yield { value: entry, kind };
    }
    if (record && (hasGroup || (!record.name && !record.srd))) {
      for (const [key, entries] of Object.entries(record)) {
        if (
          key.startsWith('_') ||
          Object.hasOwn(fiveToolsGroups, key) ||
          !Array.isArray(entries)
        )
          continue;
        hasGroup = true;
        for (const _ of entries) yield { value: null };
      }
    }
    if (!hasGroup) yield { value };
  }
}

function readImportRecord(value: unknown, kind?: FiveToolsKind) {
  const record = asRecord(value);
  if (!record) return null;
  const srd = asRecord(record.srd);
  if (!kind && srd) return readSrdRecord(srd.category, srd.record);

  const foundrySystem = kind
    ? undefined
    : (asRecord(record.system) ?? asRecord(record.data));
  const template = foundrySystem
    ? readFoundryRecord(record)
    : readFiveToolsRecord(record, kind);
  if (!template) return null;
  if (foundrySystem?.identified === false) return template;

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
      template.portraitData = candidate;
      break;
    }
    if (/^https:\/\//i.test(candidate) && URL.canParse(candidate)) {
      const url = new URL(candidate);
      if (url.protocol === 'https:' && !url.username && !url.password) {
        template.linkedPortraitUrl = url.href;
        break;
      }
    }
  }
  return template;
}

export function parseTokenImport(json: string): TokenImportResult {
  if (
    json.length > MAX_TOKEN_IMPORT_BYTES ||
    new TextEncoder().encode(json).byteLength > MAX_TOKEN_IMPORT_BYTES
  ) {
    return { ok: false, error: 'too-large' };
  }

  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { ok: false, error: 'invalid-json' };
  }

  const templates: ImportedTokenTemplate[] = [];
  let skipped = 0;
  for (const { value, kind } of importRecords(data)) {
    const template = readImportRecord(value, kind);
    if (!template) {
      skipped++;
      continue;
    }
    if (templates.length === MAX_TOKEN_IMPORT_TEMPLATES) {
      return { ok: false, error: 'too-many' };
    }
    templates.push(template);
  }

  return templates.length
    ? { ok: true, templates, skipped }
    : { ok: false, error: 'unsupported' };
}
