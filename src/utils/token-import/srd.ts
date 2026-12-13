import { createAbility } from '@/utils/token-template';

import {
  abilityScores,
  addImportStats,
  asList,
  asRecord,
  importText,
  type ImportedTokenTemplate,
  type ImportRecord,
  newImportedTemplate,
  statText,
} from './shared';

export const tokenCatalogCategories = [
  'monsters',
  'equipment',
  'magic-items',
] as const;
export type TokenCatalogCategory = (typeof tokenCatalogCategories)[number];
export const tokenCatalogIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// The 2014 API lists SRD 5.1 Appendix MM-B NPCs under /monsters.
const npcIds = new Set([
  'acolyte',
  'archmage',
  'assassin',
  'bandit',
  'bandit-captain',
  'berserker',
  'commoner',
  'cult-fanatic',
  'cultist',
  'druid',
  'gladiator',
  'guard',
  'knight',
  'mage',
  'noble',
  'priest',
  'scout',
  'spy',
  'thug',
  'tribal-warrior',
  'veteran',
]);

export function getSrdCreatureType(index: unknown) {
  return typeof index === 'string' && npcIds.has(index) ? 'npc' : 'monster';
}

const gridSizes = new Map([
  ['Large', 2],
  ['Huge', 3],
  ['Gargantuan', 4],
]);

const actionFields = [
  ['special_abilities', 'Trait'],
  ['actions', 'Action'],
  ['bonus_actions', 'Bonus Action'],
  ['reactions', 'Reaction'],
  ['legendary_actions', 'Legendary Action'],
] as const;

function referenceName(value: unknown) {
  return importText(asRecord(value)?.name ?? value);
}

function listText(value: unknown, format = referenceName, separator = ', ') {
  return (Array.isArray(value) ? value : [value])
    .map(format)
    .filter((text) => text)
    .join(separator);
}

function signedStat(value: unknown) {
  const text = statText(value);
  return text && typeof value === 'number' && value >= 0 ? `+${text}` : text;
}

function formatMonsterArmor(value: unknown) {
  const armor = asRecord(value);
  if (!armor) return statText(value);
  const score = statText(armor.value);
  const source =
    listText(armor.armor) ||
    referenceName(armor.spell) ||
    referenceName(armor.condition) ||
    importText(armor.desc) ||
    importText(armor.type);
  return score && source ? `${score} (${source})` : score;
}

function formatActionUsage(value: unknown) {
  const usage = asRecord(value);
  switch (usage?.type) {
    case 'per day': {
      const times = statText(usage.times);
      return times && `${times} per day`;
    }
    case 'recharge on roll': {
      const dice = importText(usage.dice);
      const minimum = statText(usage.min_value);
      return dice && minimum ? `Recharge on ${minimum}+ (${dice})` : '';
    }
    case 'recharge after rest': {
      const rests = listText(usage.rest_types, importText, ' or ');
      return rests && `Recharge after a ${rests} rest`;
    }
    default:
      return '';
  }
}

function formatProficiencies(value: unknown, prefix: string) {
  return listText(value, (entry) => {
    const proficiency = asRecord(entry);
    const label = referenceName(proficiency?.proficiency);
    const modifier = signedStat(proficiency?.value);
    return label.startsWith(prefix) && modifier
      ? `${label.slice(prefix.length)} ${modifier}`
      : '';
  });
}

function readMonster(name: string, record: ImportRecord) {
  const template = newImportedTemplate(
    name,
    getSrdCreatureType(record.index),
    listText(record.desc, importText, '\n\n')
  );
  const size = importText(record.size);
  template.metadata.gridSize = gridSizes.get(size) ?? 1;
  const hp = statText(record.hit_points);
  const hitDice = importText(record.hit_points_roll ?? record.hit_dice);
  const speed = asRecord(record.speed);
  const walkingFeet = Number(
    /^(\d+)\s*(?:ft\.?|feet)?$/i.exec(statText(speed?.walk))?.[1]
  );
  if (Number.isSafeInteger(walkingFeet)) {
    template.metadata.stepCount = walkingFeet;
    template.metadata.movementUnit = 'ft';
  }
  const senses = asRecord(record.senses);
  addImportStats(template, [
    ['Size', size],
    [
      'Creature Type',
      [importText(record.type), importText(record.subtype)]
        .filter((part) => part)
        .join(', '),
    ],
    ['Alignment', importText(record.alignment)],
    ['Armor Class', listText(record.armor_class, formatMonsterArmor, '; ')],
    ['Hit Points', hp && hitDice ? `${hp} (${hitDice})` : hp || hitDice],
    [
      'Speed',
      Object.entries(speed ?? {})
        .flatMap(([mode, value]) => {
          const distance = statText(value);
          if (mode === 'hover' && value === true) return ['hover'];
          if (!distance) return [];
          return [mode === 'walk' ? distance : `${mode} ${distance}`];
        })
        .join(', '),
    ],
    ['Challenge Rating', statText(record.challenge_rating)],
    ['XP', statText(record.xp)],
    ['Proficiency Bonus', signedStat(record.proficiency_bonus)],
    ...abilityScores.map(([, label]): [string, string] => [
      label,
      statText(record[label.toLowerCase()]),
    ]),
    [
      'Saving Throws',
      formatProficiencies(record.proficiencies, 'Saving Throw: '),
    ],
    ['Skills', formatProficiencies(record.proficiencies, 'Skill: ')],
    [
      'Senses',
      Object.entries(senses ?? {})
        .flatMap(([sense, value]) => {
          const distance = statText(value);
          return distance && sense !== 'passive_perception'
            ? [`${sense.replaceAll('_', ' ')} ${distance}`]
            : [];
        })
        .join(', '),
    ],
    ['Passive Perception', statText(senses?.passive_perception)],
    ['Languages', importText(record.languages)],
    ['Damage Vulnerabilities', listText(record.damage_vulnerabilities)],
    ['Damage Resistances', listText(record.damage_resistances)],
    ['Damage Immunities', listText(record.damage_immunities)],
    ['Condition Immunities', listText(record.condition_immunities)],
    ['Source', 'SRD 5.1'],
  ]);
  for (const [field, label] of actionFields) {
    for (const value of asList(record[field])) {
      const action = asRecord(value);
      const actionName = importText(action?.name);
      const description = listText(action?.desc, importText, '\n\n');
      if (!actionName && !description) continue;
      template.metadata.abilities.push({
        ...createAbility(template.metadata.abilities.length),
        name: actionName || label,
        description: [label, formatActionUsage(action?.usage), description]
          .filter((part) => part)
          .join('\n'),
        bonus: signedStat(action?.attack_bonus),
      });
    }
  }
  return template;
}

function formatDamage(value: unknown) {
  const damage = asRecord(value);
  return [importText(damage?.damage_dice), referenceName(damage?.damage_type)]
    .filter((part) => part)
    .join(' ');
}

function formatRange(value: unknown) {
  const range = asRecord(value);
  const feet = [statText(range?.normal), statText(range?.long)]
    .filter((part) => part)
    .join('/');
  return feet && `${feet} ft.`;
}

function readItem(name: string, record: ImportRecord) {
  const description = [record.desc, record.special]
    .map((value) => listText(value, importText, '\n\n'))
    .filter((part) => part)
    .join('\n\n');
  const template = newImportedTemplate(name, 'neutral', description);
  const armor = asRecord(record.armor_class);
  const armorBase = statText(armor?.base);
  const dexterityMax = statText(armor?.max_bonus);
  const cost = asRecord(record.cost);
  const speed = asRecord(record.speed);
  const weight = statText(record.weight);
  addImportStats(template, [
    ['Item Type', referenceName(record.equipment_category)],
    ['Rarity', referenceName(record.rarity)],
    ['Weight', weight && `${weight} lb.`],
    [
      'Cost',
      [statText(cost?.quantity), importText(cost?.unit)].join(' ').trim(),
    ],
    [
      'Weapon Category',
      importText(record.category_range ?? record.weapon_category),
    ],
    ['Damage', formatDamage(record.damage)],
    ['Versatile Damage', formatDamage(record.two_handed_damage)],
    ['Range', formatRange(record.range)],
    ['Thrown Range', formatRange(record.throw_range)],
    ['Properties', listText(record.properties)],
    ['Armor Category', importText(record.armor_category)],
    [
      'Armor Class',
      [
        record.armor_category === 'Shield'
          ? signedStat(armor?.base)
          : armorBase,
        armor?.dex_bonus === true ? '+ Dex modifier' : '',
        armor?.dex_bonus === true && dexterityMax
          ? `(max ${dexterityMax})`
          : '',
      ]
        .filter((part) => part)
        .join(' '),
    ],
    [
      'Minimum Strength',
      record.str_minimum === 0 ? '' : statText(record.str_minimum),
    ],
    ['Stealth Disadvantage', record.stealth_disadvantage === true ? 'Yes' : ''],
    [
      'Speed',
      [statText(speed?.quantity), importText(speed?.unit)].join(' ').trim(),
    ],
    ['Capacity', statText(record.capacity)],
    [
      'Contents',
      listText(record.contents, (entry) => {
        const content = asRecord(entry);
        const item = referenceName(content?.item);
        const quantity = statText(content?.quantity);
        return item && quantity ? `${quantity} × ${item}` : item;
      }),
    ],
    ['Variants', listText(record.variants)],
    ['Source', 'SRD 5.1'],
  ]);
  return template;
}

export function readSrdRecord(
  category: unknown,
  value: unknown
): ImportedTokenTemplate | null {
  const record = asRecord(value);
  const name = importText(record?.name);
  if (!record || !name) return null;
  switch (category) {
    case 'monsters':
      return readMonster(name, record);
    case 'equipment':
    case 'magic-items':
      return readItem(name, record);
    default:
      return null;
  }
}
