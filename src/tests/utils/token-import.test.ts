import { expect, spyOn, test } from 'bun:test';

import { tokenTemplateMetadataSchema } from '@/db/schemas/token-template/metadata/validation';
import { parseTokenTemplateMetadata } from '@/db/schemas/token-template/validation';
import { fetchTokenCatalogEntry } from '@/server/token-import-catalog';
import {
  MAX_TOKEN_IMPORT_BYTES,
  MAX_TOKEN_IMPORT_TEMPLATES,
  parseTokenImport,
  toImportedInventoryItem,
} from '@/utils/token-import';

import fiveToolsExample from '../../../docs/examples/token-import/5etools.json';
import foundryExample from '../../../docs/examples/token-import/foundry.json';

function preview(value: unknown) {
  const result = parseTokenImport(JSON.stringify(value));
  if (!result.ok) throw new Error(result.error);
  return result;
}

test('imports 5etools monsters and items with editable stats and action text', () => {
  const { templates, skipped } = preview(fiveToolsExample);
  const [monster, item] = templates;
  expect(skipped).toBe(0);
  expect(monster?.metadata).toMatchObject({
    type: 'monster',
    gridSize: 2,
    stepCount: 6,
  });
  expect(monster?.metadata.customGroups[0]?.items).toContainEqual(
    expect.objectContaining({ key: 'Hit Points', value: '26 (4d10 + 4)' })
  );
  expect(monster?.metadata.abilities[1]?.description).toContain('1d6 + 2');
  expect(item).toMatchObject({
    name: 'Greyfen Signal Lantern',
    metadata: { type: 'neutral' },
  });
  expect(item?.description).toContain('brass shutter');
});

test('imports Foundry actors, embedded equipment and standalone items', () => {
  const { templates } = preview(foundryExample);
  const [character, npc, item] = templates;
  expect(character?.metadata).toMatchObject({ type: 'character', gridSize: 1 });
  expect(character?.description).toBe(
    'A guide who marks safe paths with reed knots.'
  );
  expect(character?.metadata.inventory[0]).toMatchObject({
    name: 'Trail Lamp',
    quantity: 2,
  });
  expect(character?.metadata.abilities[0]?.name).toBe('Mark Safe Passage');
  expect(npc?.metadata).toMatchObject({
    type: 'npc',
    gridSize: 2,
    stepCount: 4,
  });
  expect(item?.metadata.type).toBe('neutral');
  expect(item?.description).toBe("Reedwatch's safe crossings & flood markers.");
});

test('skips invalid records, other Foundry systems and unresolved 5etools copies', () => {
  const { templates, skipped } = preview([
    { monster: [{ name: 'Copy', _copy: { name: 'Missing source' } }, null] },
    {
      name: 'Wrong system',
      type: 'npc',
      system: {},
      _stats: { systemId: 'pf2e' },
    },
    foundryExample[0],
  ]);
  expect(skipped).toBe(3);
  expect(templates.map(({ name }) => name)).toEqual(['Reedwatch Scout']);
});

test('counts unsupported content alongside recognized 5etools groups', () => {
  const { templates, skipped } = preview([
    {
      ...fiveToolsExample,
      spell: [{ name: 'Mist Pocket' }],
      _meta: [{ version: '1' }],
    },
    { spell: [{ name: 'Echo Trail' }, { name: 'Signal' }] },
  ]);
  expect(templates).toHaveLength(2);
  expect(skipped).toBe(3);
});

test('keeps public Foundry descriptions and omits nested unrevealed secrets', () => {
  const { templates } = preview({
    name: 'Gate Guide',
    type: 'npc',
    system: {
      details: {
        biography: {
          value:
            '<p>Public history.</p><section id="secret-1" class="secret"><section>Hidden passage.</section>More GM text.</section><section class="revealed secret"><p>Known clue.</p></section><p>Public ending.</p>',
        },
      },
    },
    items: [
      {
        name: 'Field Notes',
        type: 'loot',
        system: {
          description: {
            value: '<p>Player notes.</p><secret-block>GM notes.</secret-block>',
          },
        },
      },
    ],
  });
  const [actor] = templates;
  expect(actor?.description).toContain('Public history.');
  expect(actor?.description).toContain('Known clue.');
  expect(actor?.description).toContain('Public ending.');
  expect(actor?.description).not.toMatch(/Hidden passage|GM text/);
  expect(actor?.metadata.inventory[0]?.notes).toBe('Player notes.');
});

test('respects explicit public Foundry biographies, including an empty field', () => {
  const { templates } = preview(
    ['<p>Player-facing history.</p>', ''].map((publicBio) => ({
      name: 'Gate Guide',
      type: 'npc',
      system: {
        details: {
          biography: { public: publicBio, value: '<p>Restricted history.</p>' },
        },
      },
    }))
  );
  expect(templates.map(({ description }) => description)).toEqual([
    'Player-facing history.',
    null,
  ]);
});

test('imports standalone Foundry feats and spells with readable references', () => {
  const { templates } = preview(
    ['feat', 'spell'].map((type) => ({
      name: `Greyfen ${type}`,
      type,
      system: {
        quantity: 0,
        description: { value: '<p>The target is &Reference[prone].</p>' },
      },
    }))
  );
  expect(templates.map(toImportedInventoryItem)).toMatchObject([
    { name: 'Greyfen feat', quantity: 0, order: 0 },
    { name: 'Greyfen spell', quantity: 0, order: 1 },
  ]);
  expect(templates[1]?.description).toBe('The target is prone.');
});

test('uses player-facing text for unidentified Foundry items', () => {
  const item = {
    name: 'Hidden relic',
    type: 'equipment',
    system: {
      identified: false,
      unidentified: { name: 'Plain box', description: '<p>A pine box.</p>' },
      description: { value: '<p>Hidden powers.</p>' },
      rarity: 'rare',
    },
  };
  const { templates } = preview([
    item,
    {
      name: 'Gate Guide',
      type: 'npc',
      system: {},
      items: [
        {
          ...item,
          system: {
            ...item.system,
            unidentified: { name: 'Plain box' },
            description: {
              ...item.system.description,
              unidentified: '<p>A pine box.</p>',
            },
          },
        },
      ],
    },
  ]);
  expect(templates[0]).toMatchObject({
    name: 'Plain box',
    description: 'A pine box.',
  });
  expect(templates[0]?.metadata.customGroups).toEqual([]);
  expect(templates[1]?.metadata.inventory[0]).toMatchObject({
    name: 'Plain box',
    notes: 'A pine box.',
  });
});

test('imports SRD NPCs by catalog ID and keeps other humanoids as monsters', () => {
  const { templates } = preview(
    [
      {
        index: 'guard',
        name: 'Gate Guard',
        hit_points: 11,
        speed: { walk: '30 ft.' },
        actions: [{ name: 'Watch', desc: 'Watch the gate.' }],
      },
      { index: 'bandit-captain', name: 'Bandit Captain' },
      { index: 'goblin', name: 'Goblin' },
      { name: 'Guard' },
    ].map((record) => ({
      srd: { category: 'monsters', record: { type: 'humanoid', ...record } },
    }))
  );
  expect(templates.map(({ metadata }) => metadata.type)).toEqual([
    'npc',
    'npc',
    'monster',
    'monster',
  ]);
  const guard = templates[0]?.metadata;
  expect(guard?.stepCount).toBe(30);
  expect(guard?.abilities[0]?.name).toBe('Watch');
  expect(guard?.customGroups[0]?.items).toContainEqual(
    expect.objectContaining({ key: 'Hit Points', value: '11' })
  );
});

test('converts an SRD catalog item into editable inventory notes', () => {
  const { templates } = preview({
    srd: {
      category: 'equipment',
      record: {
        index: 'greyfen-lantern',
        name: 'Greyfen Lantern',
        equipment_category: { name: 'Adventuring Gear' },
        desc: ['A narrow lamp.'],
        cost: { quantity: 2, unit: 'gp' },
      },
    },
  });
  const [item] = templates.map(toImportedInventoryItem);
  expect(item).toMatchObject({ name: 'Greyfen Lantern', quantity: 1 });
  expect(item?.notes).toContain('A narrow lamp.');
  expect(item?.notes).toContain('Cost: 2 gp');
  expect(item?.notes).toContain('SRD 5.1');
});

// Reduced 2014 API responses, including the fields required by the catalog.
const creature = { armor_class: [], hit_points: 1 };
const mountOrVehicle = { equipment_category: { name: 'Mounts and Vehicles' } };
for (const [category, index, details, type, speed, movement] of [
  [
    'monsters',
    'priest',
    { ...creature, speed: { walk: '25 ft.' } },
    'npc',
    '25 ft.',
    25,
  ],
  [
    'monsters',
    'aboleth',
    { ...creature, speed: { walk: '10 ft.', swim: '40 ft.' } },
    'monster',
    '10 ft., swim 40 ft.',
    10,
  ],
  [
    'monsters',
    'air-elemental',
    { ...creature, speed: { fly: '90 ft.', hover: true } },
    'monster',
    'fly 90 ft., hover',
    undefined,
  ],
  [
    'monsters',
    'ghost',
    { ...creature, speed: { walk: '0 ft.', fly: '40 ft.', hover: true } },
    'monster',
    '0 ft., fly 40 ft., hover',
    0,
  ],
  [
    'equipment',
    'horse-riding',
    { ...mountOrVehicle, speed: { quantity: 60, unit: 'ft/round' } },
    'neutral',
    '60 ft/round',
    undefined,
  ],
  [
    'equipment',
    'rowboat',
    { ...mountOrVehicle, speed: { quantity: 1.5, unit: 'mph' } },
    'neutral',
    '1.5 mph',
    undefined,
  ],
  [
    'magic-items',
    'boots-of-speed',
    { desc: ['Doubles walking speed.'] },
    'neutral',
    undefined,
    undefined,
  ],
] as const) {
  test(`parses speed and movement from SRD ${category}/${index}`, async () => {
    const request = spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json({ index, name: index, ...details })
    );
    try {
      const { json } = await fetchTokenCatalogEntry(category, index);
      const result = parseTokenImport(json);
      if (!result.ok) throw new Error(result.error);
      const saved = tokenTemplateMetadataSchema.parse(
        result.templates[0]?.metadata
      );
      const metadata = parseTokenTemplateMetadata(JSON.stringify(saved));
      const stats = metadata.customGroups.flatMap((group) => group.items);
      expect(metadata.type).toBe(type);
      expect(stats.find((stat) => stat.key === 'Speed')?.value).toBe(speed);
      expect(metadata.stepCount).toBe(movement);
      expect(metadata.movementUnit).toBe(
        movement === undefined ? undefined : 'ft'
      );
    } finally {
      request.mockRestore();
    }
  });
}

test('preserves movement on existing sheets without a unit', () => {
  const metadata = parseTokenTemplateMetadata('{"type":"npc","stepCount":5}');
  expect(metadata.stepCount).toBe(5);
  expect(metadata.movementUnit).toBeUndefined();
});

test('keeps SRD feet, converts Foundry and 5etools to steps and preserves zero', () => {
  const { templates } = preview([
    {
      srd: {
        category: 'monsters',
        record: {
          name: 'Greyfen Flyer',
          speed: { walk: '35 ft.', fly: '60 ft.' },
        },
      },
    },
    {
      name: 'Guide',
      type: 'character',
      system: { attributes: { movement: { walk: 9, units: 'm' } } },
    },
    {
      monster: [
        { name: 'Sentry', speed: { walk: 0, fly: 30 } },
        { name: 'Flyer', speed: { fly: 30 } },
      ],
    },
  ]);
  expect(templates.map(({ metadata }) => metadata.stepCount)).toEqual([
    35,
    6,
    0,
    undefined,
  ]);
});

test('prepares embedded and linked portraits without exposing unidentified item art', () => {
  const image = 'data:image/png;base64,iVBORw0KGgo=';
  const { templates } = preview([
    {
      name: 'Guide',
      type: 'character',
      system: {},
      prototypeToken: { texture: { src: image } },
    },
    {
      item: [
        {
          name: 'Lantern',
          tokenHref: {
            type: 'external',
            url: 'https://example.com/lantern.png',
          },
        },
      ],
    },
    { name: 'Relic', type: 'loot', img: image, system: { identified: false } },
  ]);
  expect(templates[0]?.portraitData).toBe(image);
  expect(templates[1]?.linkedPortraitUrl).toBe(
    'https://example.com/lantern.png'
  );
  expect(templates[2]?.portraitData).toBeUndefined();
});

test('preserves Foundry inventory portraits at their imported inventory positions', () => {
  const image = 'data:image/png;base64,iVBORw0KGgo=';
  const { templates } = preview({
    name: 'Guide',
    type: 'character',
    system: {},
    items: [
      { name: 'Scout', type: 'class', img: image, system: { levels: 1 } },
      { name: 'Lamp', type: 'equipment', img: image, system: { quantity: 2 } },
      { name: 'Signal', type: 'feat', img: image, system: {} },
      {
        name: 'Relic',
        type: 'loot',
        img: image,
        system: { identified: false },
      },
      { name: 'Rope', type: 'equipment', img: 'icons/rope.webp', system: {} },
      {
        name: 'Map',
        type: 'loot',
        img: 'https://example.com/map.webp',
        data: {},
      },
    ],
  });
  expect(templates[0]?.metadata.inventory.map(({ name }) => name)).toEqual([
    'Lamp',
    'Unidentified item',
    'Rope',
    'Map',
  ]);
  expect(templates[0]?.inventoryPortraits).toEqual({
    0: { portraitData: image },
    3: { linkedPortraitUrl: 'https://example.com/map.webp' },
  });
  expect(templates[0]?.metadata.inventory[0]?.quantity).toBe(2);
});

test('reports invalid, unsupported and oversized batches before saving', () => {
  expect(parseTokenImport('oops')).toEqual({
    ok: false,
    error: 'invalid-json',
  });
  expect(parseTokenImport('{"spell":[]}')).toEqual({
    ok: false,
    error: 'unsupported',
  });
  expect(
    parseTokenImport(`"${'é'.repeat(MAX_TOKEN_IMPORT_BYTES / 2)}"`)
  ).toEqual({
    ok: false,
    error: 'too-large',
  });
  const item = { name: 'Torch', type: 'G' };
  expect(
    parseTokenImport(
      JSON.stringify({ item: Array(MAX_TOKEN_IMPORT_TEMPLATES + 1).fill(item) })
    )
  ).toEqual({
    ok: false,
    error: 'too-many',
  });
});
