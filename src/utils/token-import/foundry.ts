import { MAX_TOKEN_GRID_SIZE } from '@/utils/map-grid';
import { createAbility, createInventoryItem } from '@/utils/token-template';

import {
  abilityScores,
  addImportStats,
  asList,
  asRecord,
  type ImportedTokenTemplate,
  type ImportRecord,
  importText,
  movementStepCount,
  newImportedTemplate,
  readImportPortrait,
  statText,
} from './shared';

const physicalItemTypes = new Set([
  'weapon',
  'equipment',
  'consumable',
  'tool',
  'loot',
  'container',
  'backpack',
]);
const abilityItemTypes = new Set(['feat', 'spell']);

const blockTags = new Set([
  'br',
  'div',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'li',
  'ol',
  'p',
  'section',
  'tr',
  'ul',
]);

const htmlEntities = new Map([
  ['amp', '&'],
  ['apos', "'"],
  ['gt', '>'],
  ['lt', '<'],
  ['nbsp', ' '],
  ['quot', '"'],
  ['ndash', '–'],
  ['mdash', '—'],
  ['rsquo', '’'],
  ['lsquo', '‘'],
  ['rdquo', '”'],
  ['ldquo', '“'],
  ['hellip', '…'],
]);

function decodeHtmlEntities(value: string) {
  return value.replace(
    /&(#x[\da-f]+|#\d+|[a-z]+);/gi,
    (match, entity: string) => {
      if (!entity.startsWith('#')) {
        return htmlEntities.get(entity.toLowerCase()) ?? match;
      }

      const hex = entity[1]?.toLowerCase() === 'x';
      const codePoint = Number.parseInt(
        entity.slice(hex ? 2 : 1),
        hex ? 16 : 10
      );
      return codePoint > 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : '';
    }
  );
}

function isSecretSection(attributes: string) {
  const attribute =
    /([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g;
  for (const [
    ,
    name,
    doubleQuoted,
    singleQuoted,
    unquoted,
  ] of attributes.matchAll(attribute)) {
    if (name?.toLowerCase() !== 'class') continue;
    const classes = decodeHtmlEntities(
      doubleQuoted ?? singleQuoted ?? unquoted ?? ''
    ).split(/\s+/);
    return classes.includes('secret') && !classes.includes('revealed');
  }
  return false;
}

function descriptionText(value: unknown): string {
  if (typeof value !== 'string') return '';

  const html = value
    .replace(/<!--[\s\S]*?(?:-->|$)/g, '')
    .replace(
      /<(script|style|template|iframe)(?=[\s/>])(?:"[^"]*"|'[^']*'|[^'"<>])*>[\s\S]*?(?:<\/\1\s*>|$)/gi,
      ''
    );
  const tags =
    /<(\/?)([a-z][\w:-]*)(?=[\s/>])((?:"[^"]*"|'[^']*'|[^'"<>])*)>/gi;
  const chunks: string[] = [];
  const hiddenSections: string[] = [];
  let textStart = 0;
  for (const match of html.matchAll(tags)) {
    const [, closing, tag, attributes = ''] = match;
    const name = tag?.toLowerCase();
    if (!hiddenSections.length) chunks.push(html.slice(textStart, match.index));
    textStart = match.index + match[0].length;

    // Foundry uses secret sections to keep GM text out of player sheets.
    if (name === 'section' || name === 'secret-block') {
      if (closing) {
        if (hiddenSections.at(-1) === name) hiddenSections.pop();
      } else if (
        hiddenSections.length ||
        name === 'secret-block' ||
        isSecretSection(attributes)
      ) {
        hiddenSections.push(name);
      }
    }
    if (!hiddenSections.length && name && blockTags.has(name))
      chunks.push('\n');
  }
  if (!hiddenSections.length) chunks.push(html.slice(textStart));

  const text = decodeHtmlEntities(chunks.join(''))
    .replace(
      /&Reference\[([^[\]\n]*)\](?:\{([^}]*)\})?/gi,
      (_, reference: string, label?: string) => label || reference
    )
    .replace(
      /@(?:UUID|Embed|Compendium|Actor|Item|Macro)\[[^[\]\n]*\](?:\{([^}]*)\})?/gi,
      '$1'
    )
    .replace(/\[\[[^[\]\n]*\]\](?:\{([^}]*)\})?/g, '$1')
    .replace(/[\t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n');

  return importText(text);
}

function systemData(record: ImportRecord): ImportRecord | undefined {
  return asRecord(record.system) ?? asRecord(record.data);
}

function itemName(record: ImportRecord, system: ImportRecord) {
  return system.identified === false
    ? importText(asRecord(system.unidentified)?.name) || 'Unidentified item'
    : importText(record.name);
}

function itemDescription(system: ImportRecord): string {
  const description = asRecord(system.description);
  if (system.identified === false) {
    return descriptionText(
      asRecord(system.unidentified)?.description ?? description?.unidentified
    );
  }
  return (
    descriptionText(description?.value ?? system.description) ||
    descriptionText(description?.chat)
  );
}

function valueWithUnit(value: unknown, unit: unknown): string {
  const amount = statText(value);
  return amount ? `${amount} ${importText(unit)}`.trimEnd() : '';
}

function itemQuantity(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) {
    return value;
  }
}

function readActor(
  record: ImportRecord,
  system: ImportRecord,
  name: string,
  type: 'character' | 'npc'
): ImportedTokenTemplate {
  const details = asRecord(system.details);
  const biography = asRecord(details?.biography);
  const template = newImportedTemplate(
    name,
    type,
    descriptionText(
      biography && Object.hasOwn(biography, 'public')
        ? biography.public
        : (biography?.value ?? details?.biography)
    )
  );

  const token = asRecord(record.prototypeToken) ?? asRecord(record.token);
  const size = Math.max(
    typeof token?.width === 'number' && Number.isFinite(token.width)
      ? token.width
      : 1,
    typeof token?.height === 'number' && Number.isFinite(token.height)
      ? token.height
      : 1
  );
  template.metadata.gridSize = Math.min(
    MAX_TOKEN_GRID_SIZE,
    Math.ceil(Math.max(1, size))
  );

  const { inventory, abilities } = template.metadata;
  const classes: string[] = [];
  let classLevels = 0;
  let species = '';
  for (const entry of asList(record.items)) {
    const item = asRecord(entry);
    if (!item) continue;

    const itemType = importText(item.type);
    const data = systemData(item) ?? {};
    const name = itemName(item, data);
    if (!name) continue;

    if (itemType === 'class') {
      const level = data.levels;
      if (
        typeof level === 'number' &&
        Number.isSafeInteger(level) &&
        level > 0
      ) {
        classes.push(`${name} ${level}`);
        classLevels += level;
      } else {
        classes.push(name);
      }
    } else if (itemType === 'race') {
      species ||= name;
    } else if (abilityItemTypes.has(itemType)) {
      abilities.push({
        ...createAbility(abilities.length),
        name,
        description: itemDescription(data),
      });
    } else if (physicalItemTypes.has(itemType)) {
      if (data.identified !== false) {
        const portrait = readImportPortrait(item);
        if (portrait.portraitData || portrait.linkedPortraitUrl) {
          template.inventoryPortraits ??= {};
          template.inventoryPortraits[inventory.length] = portrait;
        }
      }
      inventory.push({
        ...createInventoryItem(inventory.length),
        name,
        quantity: itemQuantity(data.quantity) ?? 1,
        notes: itemDescription(data),
      });
    }
  }

  const attributes = asRecord(system.attributes);
  const abilityValues = asRecord(system.abilities);
  const hp = asRecord(attributes?.hp);
  const ac = asRecord(attributes?.ac);
  const movement = asRecord(attributes?.movement);
  const speeds = asRecord(movement?.speeds) ?? movement;
  const walkingSpeed = speeds?.walk ?? asRecord(attributes?.speed)?.value;
  template.metadata.stepCount = movementStepCount(
    walkingSpeed,
    movement?.units ?? 'ft'
  );
  const creatureType = asRecord(details?.type);
  addImportStats(template, [
    ['Class', classes.join(', ')],
    [
      'Level',
      statText(details?.level) || (classLevels ? String(classLevels) : ''),
    ],
    ['Species', species],
    [
      'Creature type',
      statText(creatureType?.custom) ||
        statText(creatureType?.value ?? details?.type),
    ],
    ['Challenge rating', statText(details?.cr)],
    ['Alignment', statText(details?.alignment)],
    [
      'Armor class',
      statText(ac?.value ?? ac?.override ?? ac?.flat ?? attributes?.ac),
    ],
    [
      'Hit points',
      [statText(hp?.value), statText(hp?.max)]
        .filter((value) => !!value)
        .join(' / '),
    ],
    ['Speed', valueWithUnit(walkingSpeed, movement?.units)],
    ['Climb speed', valueWithUnit(speeds?.climb, movement?.units)],
    ['Fly speed', valueWithUnit(speeds?.fly, movement?.units)],
    ['Swim speed', valueWithUnit(speeds?.swim, movement?.units)],
    ['Burrow speed', valueWithUnit(speeds?.burrow, movement?.units)],
    ...abilityScores.map(([key, label]): [string, string] => [
      label,
      statText(asRecord(abilityValues?.[key])?.value),
    ]),
  ]);
  return template;
}

export function readFoundryRecord(
  record: ImportRecord
): ImportedTokenTemplate | null {
  const stats = asRecord(record._stats);
  const exportSource = asRecord(stats?.exportSource);
  const originalExport = asRecord(asRecord(record.flags)?.exportSource);
  const sourceSystems = [
    stats?.systemId,
    exportSource?.systemId,
    originalExport?.system,
  ];
  if (
    sourceSystems.some(
      (value) => typeof value === 'string' && value !== '' && value !== 'dnd5e'
    )
  ) {
    return null;
  }

  const documentName = importText(record.name);
  const type = importText(record.type);
  const system = systemData(record);
  if (!documentName || !system) return null;

  if (type === 'character' || type === 'npc')
    return readActor(record, system, documentName, type);
  if (!physicalItemTypes.has(type) && !abilityItemTypes.has(type)) return null;

  const template = newImportedTemplate(
    itemName(record, system),
    'neutral',
    itemDescription(system)
  );
  template.itemQuantity = itemQuantity(system.quantity);
  if (system.identified === false) return template;
  const weight = asRecord(system.weight);
  const price = asRecord(system.price);
  const range = asRecord(system.range);
  addImportStats(template, [
    ['Item type', type],
    ['Quantity', statText(system.quantity)],
    [
      'Rarity',
      asList(system.rarities)
        .map(importText)
        .filter((value) => !!value)
        .join(', ') || statText(system.rarity),
    ],
    ['Weight', valueWithUnit(weight?.value ?? system.weight, weight?.units)],
    ['Price', valueWithUnit(price?.value ?? system.price, price?.denomination)],
    ['Armor class', statText(asRecord(system.armor)?.value)],
    ['Range', valueWithUnit(range?.value, range?.units)],
  ]);
  return template;
}
