import { createAbility } from '@/utils/token-template';

import {
  abilityScores,
  addImportStats,
  asList,
  asRecord,
  importText,
  type ImportedTokenTemplate,
  type ImportRecord,
  movementStepCount,
  newImportedTemplate,
  statText,
} from './shared';

const sizes = new Map([
  ['F', 'Fine'],
  ['D', 'Diminutive'],
  ['T', 'Tiny'],
  ['S', 'Small'],
  ['M', 'Medium'],
  ['L', 'Large'],
  ['H', 'Huge'],
  ['G', 'Gargantuan'],
  ['C', 'Colossal'],
  ['V', 'Varies'],
]);

const gridSizes = new Map([
  ['L', 2],
  ['H', 3],
  ['G', 4],
  ['C', 5],
]);

const itemTypes = new Map([
  ['$', 'Treasure'],
  ['$A', 'Art object'],
  ['$C', 'Coinage'],
  ['$G', 'Gemstone'],
  ['A', 'Ammunition'],
  ['AF', 'Firearm ammunition'],
  ['AIR', 'Air vehicle'],
  ['AT', 'Artisan’s tools'],
  ['EXP', 'Explosive'],
  ['G', 'Adventuring gear'],
  ['GS', 'Gaming set'],
  ['HA', 'Heavy armor'],
  ['INS', 'Musical instrument'],
  ['LA', 'Light armor'],
  ['M', 'Melee weapon'],
  ['MA', 'Medium armor'],
  ['MNT', 'Mount'],
  ['OTH', 'Other'],
  ['P', 'Potion'],
  ['R', 'Ranged weapon'],
  ['RD', 'Rod'],
  ['RG', 'Ring'],
  ['S', 'Shield'],
  ['SC', 'Scroll'],
  ['SCF', 'Spellcasting focus'],
  ['SHP', 'Water vehicle'],
  ['ST', 'Staff'],
  ['T', 'Tool'],
  ['TAH', 'Tack and harness'],
  ['TG', 'Trade good'],
  ['VEH', 'Land vehicle'],
  ['WD', 'Wand'],
]);

const damageTypes = new Map([
  ['A', 'acid'],
  ['B', 'bludgeoning'],
  ['C', 'cold'],
  ['F', 'fire'],
  ['O', 'force'],
  ['L', 'lightning'],
  ['N', 'necrotic'],
  ['P', 'piercing'],
  ['I', 'poison'],
  ['Y', 'psychic'],
  ['R', 'radiant'],
  ['S', 'slashing'],
  ['T', 'thunder'],
]);

const attackLabels = new Map([
  ['m', 'Melee Attack'],
  ['r', 'Ranged Attack'],
  ['m,r', 'Melee or Ranged Attack'],
  ['mw', 'Melee Weapon Attack'],
  ['rw', 'Ranged Weapon Attack'],
  ['mw,rw', 'Melee or Ranged Weapon Attack'],
  ['ms', 'Melee Spell Attack'],
  ['rs', 'Ranged Spell Attack'],
  ['ms,rs', 'Melee or Ranged Spell Attack'],
]);

function renderTag(tag: string, parts: string) {
  const [value = '', second, display] = parts.split('|', 3);
  const key = tag.toLowerCase();
  switch (key) {
    case 'atk':
    case 'atkr':
      return `${attackLabels.get(value) ?? (value || 'Attack')}${key === 'atkr' ? ' Roll' : ''}:`;
    case 'h':
      return 'Hit: ';
    case 'm':
      return 'Miss: ';
    case 'hom':
      return 'Hit or Miss: ';
    case 'hit':
    case 'd20':
      return second || (/^\d+$/.test(value) ? `+${value}` : value);
    case 'dc':
      return `DC ${second || value}`;
    case 'actsave':
      return `${abilityScores.find(([abbr]) => abbr === value)?.[1] ?? value} Saving Throw:`;
    case 'actsavefail':
      return value ? `Failure ${value}:` : 'Failure:';
    case 'actsavefailby':
      return `Failure by ${value} or More:`;
    case 'actsavesuccess':
      return 'Success:';
    case 'actsavesuccessorfail':
      return 'Failure or Success:';
    case 'acttrigger':
      return 'Trigger:';
    case 'actresponse':
      return value.includes('d') ? 'Response—' : 'Response:';
    case 'recharge':
      return value && value !== '6' ? `(Recharge ${value}–6)` : '(Recharge 6)';
    case 'chance':
      return second || `${value}%`;
    case 'dice':
    case 'damage':
      return second || value;
    case 'scaledice':
    case 'scaledamage':
      return value;
    default:
      return display || value;
  }
}

function plainText(value: unknown): string {
  let text = statText(value);
  // shortcut: unwrap four nested tag levels, expand only if supported exports need more.
  for (let pass = 0; pass < 4 && text.includes('{@'); pass++) {
    const next = text.replace(
      /\{@([a-z][a-z\d]*)(?:[ \t\n]([^{}]*))?\}/gi,
      (_, tag: string, parts: string = '') => renderTag(tag, parts)
    );
    if (next === text) break;
    text = next;
  }
  return importText(text);
}

function entryText(value: unknown) {
  let nodesLeft = 2048;
  // shortcut: render common text structures, add dedicated handling when an export needs another entry type.
  function render(node: unknown, depth: number, separator = '\n'): string {
    if (nodesLeft <= 0) return '';
    nodesLeft--;
    if (depth > 12) return '';
    if (Array.isArray(node)) {
      const parts: string[] = [];
      for (const child of node) {
        if (nodesLeft <= 0) break;
        const text = render(child, depth + 1);
        if (text) parts.push(text);
      }
      return parts.join(separator);
    }

    const entry = asRecord(node);
    if (!entry) return plainText(node);
    if (entry.type === 'image' || entry.type === 'gallery') return '';
    if (entry.type === 'table') {
      const lines = [
        plainText(entry.caption),
        render(entry.colLabels, depth + 1, ' | '),
      ];
      for (const row of asList(entry.rows)) {
        if (nodesLeft <= 0) break;
        lines.push(render(asRecord(row)?.row ?? row, depth + 1, ' | '));
      }
      return lines.filter((line) => line).join('\n');
    }
    if (entry.type === 'cell') {
      const roll = asRecord(entry.roll);
      const range = [statText(roll?.min), statText(roll?.max)].filter(
        (part) => part
      );
      return render(entry.entry ?? roll?.exact, depth + 1) || range.join('–');
    }
    const name = plainText(entry.name);
    const body = render(
      entry.entries ?? entry.entry ?? entry.items ?? entry.tables,
      depth + 1
    );
    return [name, body].filter((part) => part).join('\n');
  }
  return render(value, 0);
}

function listText(value: unknown, format = plainText, separator = ', ') {
  return (Array.isArray(value) ? value : [value])
    .map(format)
    .filter((text) => text)
    .join(separator);
}

function signedStats(value: unknown) {
  return Object.entries(asRecord(value) ?? {})
    .map(([key, value]) => {
      const text = entryText(value);
      return text && key !== 'special' ? `${key} ${text}` : text;
    })
    .filter((entry) => entry)
    .join(', ');
}

function formatArmorClass(value: unknown): string {
  const armor = asRecord(value);
  if (!armor) return plainText(value);
  const sources = listText(armor.from);
  return [
    plainText(armor.special ?? armor.ac),
    sources && `(${sources})`,
    plainText(armor.condition),
  ]
    .filter((part) => part)
    .join(' ');
}

function feet(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value)
    ? `${value} ft.`
    : plainText(value);
}

function formatSpeed(value: unknown) {
  const speed = asRecord(value);
  if (!speed) return feet(value);
  const modes = ['walk', 'burrow', 'climb', 'fly', 'swim'];
  return (
    modes
      .map((mode) => {
        const distance = asRecord(speed[mode]);
        const text = feet(distance?.number ?? speed[mode]);
        if (!text) return '';
        return [
          mode === 'walk' ? '' : mode,
          text,
          plainText(distance?.condition),
          mode === 'fly' && speed.canHover === true ? '(hover)' : '',
        ]
          .filter((part) => part)
          .join(' ');
      })
      .filter((mode) => mode)
      .join(', ') || plainText(speed.special)
  );
}

function formatDefenses(value: unknown, field: string) {
  function format(entry: unknown, depth: number): string {
    if (depth > 8) return '';
    const group = asRecord(entry);
    if (!group) return plainText(entry);
    return [
      plainText(group.preNote),
      listText(group[field], (child) => format(child, depth + 1)) ||
        plainText(group.special),
      plainText(group.note),
    ]
      .filter((part) => part)
      .join(' ');
  }
  return listText(value, (entry) => format(entry, 0), '; ');
}

const abilityFields = [
  ['trait', 'Trait'],
  ['action', 'Action'],
  ['bonus', 'Bonus Action'],
  ['reaction', 'Reaction'],
  ['legendary', 'Legendary Action'],
  ['mythic', 'Mythic Action'],
] as const;

function readMonster(name: string, record: ImportRecord) {
  const template = newImportedTemplate(
    name,
    'monster',
    entryText(record.entries ?? record.description)
  );
  const size = Array.isArray(record.size) ? record.size[0] : record.size;
  template.metadata.gridSize = gridSizes.get(importText(size)) ?? 1;
  const speed = asRecord(record.speed);
  const walkingSpeed = speed ? speed.walk : record.speed;
  template.metadata.stepCount = movementStepCount(
    asRecord(walkingSpeed)?.number ?? walkingSpeed
  );
  const hp = asRecord(record.hp);
  const hpAverage = plainText(hp?.average);
  const hpFormula = plainText(hp?.formula);
  const cr = asRecord(record.cr);
  const type = asRecord(record.type);
  addImportStats(template, [
    [
      'Size',
      listText(
        record.size,
        (value) => sizes.get(importText(value)) ?? plainText(value),
        ' or '
      ),
    ],
    ['Creature Type', plainText(type?.type ?? record.type)],
    ['Armor Class', listText(record.ac, formatArmorClass, '; ')],
    [
      'Hit Points',
      hpAverage && hpFormula
        ? `${hpAverage} (${hpFormula})`
        : hpAverage || hpFormula || plainText(hp?.special ?? record.hp),
    ],
    ['Speed', formatSpeed(record.speed)],
    ['Challenge Rating', plainText(cr?.cr ?? record.cr)],
    ['Challenge Rating in Lair', plainText(cr?.lair)],
    ['Challenge Rating in Coven', plainText(cr?.coven)],
    ...abilityScores.map(([key, label]): [string, string] => [
      label,
      plainText(asRecord(record[key])?.special ?? record[key]),
    ]),
    ['Saving Throws', signedStats(record.save)],
    ['Skills', signedStats(record.skill)],
    ['Senses', listText(record.senses)],
    ['Passive Perception', plainText(record.passive)],
    ['Languages', listText(record.languages)],
    ['Damage Vulnerabilities', formatDefenses(record.vulnerable, 'vulnerable')],
    ['Damage Resistances', formatDefenses(record.resist, 'resist')],
    ['Damage Immunities', formatDefenses(record.immune, 'immune')],
    [
      'Condition Immunities',
      formatDefenses(record.conditionImmune, 'conditionImmune'),
    ],
    ['Legendary Actions', plainText(record.legendaryActions)],
    ['Source', plainText(record.source)],
  ]);
  for (const [field, label] of abilityFields) {
    for (const value of asList(record[field])) {
      const feature = asRecord(value);
      const featureName = plainText(feature?.name);
      const text = entryText(
        feature ? (feature.entries ?? feature.entry) : value
      );
      if (!featureName && !text) continue;
      template.metadata.abilities.push({
        ...createAbility(template.metadata.abilities.length),
        name: featureName || label,
        description: text ? `${label}\n${text}` : label,
      });
    }
  }
  return template;
}

function readItem(name: string, record: ImportRecord) {
  const template = newImportedTemplate(
    name,
    'neutral',
    entryText([record.entries ?? record.description, record.additionalEntries])
  );
  const type = importText(record.type).split('|', 1)[0] ?? '';
  const damageType = plainText(record.dmgType);
  const damageLabel = damageTypes.get(damageType) ?? damageType;
  const damage = (value: unknown) => {
    const text = plainText(value);
    return text ? [text, damageLabel].filter((part) => part).join(' ') : '';
  };
  const weight = plainText(record.weight);
  const cost = plainText(record.value);
  addImportStats(template, [
    [
      'Item Type',
      itemTypes.get(type) ??
        (type || (record.wondrous === true ? 'Wondrous item' : '')),
    ],
    ['Rarity', plainText(record.rarity)],
    [
      'Attunement',
      record.reqAttune === true ? 'Required' : plainText(record.reqAttune),
    ],
    ['Weight', weight && `${weight} lb.`],
    ['Value', cost && `${cost} cp`],
    ['Weapon Category', plainText(record.weaponCategory)],
    ['Damage', damage(record.dmg1)],
    ['Versatile Damage', damage(record.dmg2)],
    ['Range', feet(record.range)],
    ['Armor Class', plainText(record.ac)],
    ['Charges', plainText(record.charges)],
    ['Source', plainText(record.source)],
  ]);
  return template;
}

export function readFiveToolsRecord(
  record: ImportRecord,
  kind?: 'monster' | 'item'
): ImportedTokenTemplate | null {
  const name = plainText(importText(record.name));
  if (!name || record._copy != null) return null;
  if (kind === 'monster') return readMonster(name, record);
  if (kind === 'item') return readItem(name, record);

  const hasScores =
    abilityScores.filter(([key]) => !!statText(record[key])).length >= 3;
  if (
    (hasScores &&
      (record.hp != null || record.ac != null || record.cr != null)) ||
    (record.size != null && record.hp != null && record.ac != null)
  ) {
    return readMonster(name, record);
  }
  const type = importText(record.type).split('|', 1)[0] ?? '';
  if (
    itemTypes.has(type) ||
    record.wondrous === true ||
    !!statText(record.rarity) ||
    !!statText(record.weaponCategory) ||
    !!statText(record.dmg1)
  ) {
    return readItem(name, record);
  }
  return null;
}
