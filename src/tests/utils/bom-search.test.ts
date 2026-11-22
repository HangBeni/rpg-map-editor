import { expect, test } from 'bun:test';

import type { BuildRegion } from '@/db/schemas/map-build-plan/validation';
import { prepareBomSearch } from '@/utils/bom-search';
import { bomFiltersSchema, type SearchPart } from '@/utils/schemas/bom-search';

const flat: SearchPart = {
  shape: 'flat',
  quantity: 1,
};
const region = (overrides: Partial<BuildRegion> = {}): BuildRegion => ({
  id: crypto.randomUUID(),
  name: 'part',
  shape: 'flat',
  width: 100,
  length: 50,
  height: null,
  x: 0,
  y: 0,
  cells: [],
  reason: '',
  source: null,
  disposition: 'included',
  ...overrides,
});
const search = (parts: SearchPart[], mode: 'full' | 'partial' = 'full') =>
  prepareBomSearch({ parts, mode });

test('10×10 drawings use the bottom-right cells and accept older 8×8 sketches', () => {
  for (const drawing of [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0b1100000000],
    [0, 0, 0, 0, 0, 0, 0, 0b11000000],
  ]) {
    const filters = bomFiltersSchema.parse({
      parts: [{ ...flat, drawing }],
      mode: 'full',
    });
    expect(
      prepareBomSearch(filters)([region()], null)?.lines[0]?.matches[0]?.overlap
    ).toBe(1);
  }
});

test('shortage, exact stock and surplus rank independently of eligibility', () => {
  const regions = Array.from({ length: 4 }, () => region());
  for (const [qty, score] of [
    [0, 50],
    [2, 75],
    [4, 100],
    [6, 100],
  ] as const) {
    const result = search([{ ...flat, quantity: qty }])(regions, 1);
    expect(result?.score).toBe(score);
    expect(result?.lines[0]?.available).toBe(qty);
  }
});
test('overlapping inputs reassign stock and never spend the same piece twice', () => {
  const regions = [region(), region({ width: 50 })];
  const wide = { ...flat, drawing: [3, 0, 0, 0, 0, 0, 0, 0] };
  expect(search([flat])(regions, 1)?.score).toBe(75);
  expect(search([flat, wide])(regions, 1)?.score).toBe(100);
});
test('type searches work on unscaled maps and model maps are included by default', () => {
  const box = { ...flat, shape: 'box' as const };
  expect(
    search([box])(
      [region({ shape: 'box' }), region({ disposition: 'review' })],
      null
    )?.score
  ).toBe(100);
  expect(search([box])([region({ shape: 'box' }), region()], null)).toBeNull();
  expect(
    bomFiltersSchema.parse({ parts: [box], mode: 'full' }).includeModelMaps
  ).toBe(true);
  expect(search([])([], null)?.score).toBeNull();
});
test('a small L matches a translated, rotated footprint twenty times larger without map scale', () => {
  const cells: string[] = [];
  for (let y = 0; y < 40; y++)
    for (let x = 0; x < 60; x++) {
      if (y < 20 || x < 20) cells.push(`${x - 100}:${y + 200}`);
    }
  const sketch = {
    ...flat,
    shape: 'outline' as const,
    drawing: [0, 4, 4, 12, 0, 0, 0, 0],
  };
  const r = region({
    shape: 'area',
    width: 60,
    length: 40,
    cells,
    x: -100,
    y: 200,
  });
  expect(search([sketch])([r], null)?.lines[0]?.matches[0]?.overlap).toBe(1);
  const mirrored = {
    ...r,
    cells: cells.map((cell) => {
      const [x, y] = cell.split(':');
      return `${-Number(x)}:${y}`;
    }),
  };
  expect(
    search([sketch])([mirrored], 25)?.lines[0]?.matches[0]?.overlap ?? 0
  ).toBeLessThan(1);
});
test('uniform scaling preserves aspect ratio for rectangular pieces', () => {
  const sketch = { ...flat, drawing: [3, 0, 0, 0, 0, 0, 0, 0] };
  expect(
    search([sketch])([region({ width: 1000, length: 500 })], null)?.lines[0]
      ?.matches[0]?.overlap
  ).toBe(1);
  expect(search([sketch])([region({ width: 500, length: 500 })], 1)).toBeNull();
});
test('drawn overlap counts holes and supports quarter turns', () => {
  const part: SearchPart = {
    ...flat,
    shape: 'area',
    drawing: [15, 15, 15, 15, 15, 0, 0, 0],
  };
  const cells = Array.from(
    { length: 20 },
    (_, i) => `${10 + (i % 5)}:${20 + Math.floor(i / 5)}`
  );
  const target = region({
    shape: 'outline',
    width: 5,
    length: 4,
    x: 10,
    y: 20,
    cells: cells.filter((_, i) => ![6, 7, 8].includes(i)),
  });
  expect(search([part])([target], 1)?.matched).toBe(1);
  expect(
    search([part])(
      [{ ...target, cells: target.cells.filter((c) => c !== '11:22') }],
      1
    )?.lines[0]?.matches[0]?.overlap
  ).toBeCloseTo(0.8);
  const l = { ...part, drawing: [1, 1, 3, 0, 0, 0, 0, 0] };
  expect(
    search([l])(
      [
        region({
          shape: 'outline',
          width: 3,
          length: 2,
          cells: ['0:0', '1:0', '2:0', '0:1'],
        }),
      ],
      1
    )?.matched
  ).toBe(1);
});
test('rough drawings qualify at 65% overlap in either search mode', () => {
  const square = { ...flat, drawing: [1, 0, 0, 0, 0, 0, 0, 0] };
  for (const mode of ['full', 'partial'] as const) {
    const match = search([square], mode);
    expect(
      match([region({ width: 100, length: 65 })], null)?.lines[0]?.matches[0]
        ?.overlap
    ).toBe(0.65);
    expect(match([region({ width: 100, length: 64 })], null)).toBeNull();
  }
});
test('flat and area substitute for outlines in both directions in full build', () => {
  for (const [from, to] of [
    ['flat', 'outline'],
    ['area', 'outline'],
    ['outline', 'flat'],
    ['outline', 'area'],
  ] as const) {
    const result = search([{ ...flat, shape: from }])(
      [region({ shape: to, width: 1, length: 1, cells: ['0:0'] })],
      1
    );
    expect(result?.score).toBe(100);
    expect(result?.lines[0]?.matches[0]?.shape).toBe(from);
  }
});

test('a coarse lake sketch matches an outline with a longer diagonal tip and uneven shore', () => {
  const sketch = {
    ...flat,
    shape: 'outline' as const,
    drawing: [64, 32, 62, 62, 62, 62, 62, 0],
  };
  const shore = [
    '......#',
    '.....#.',
    '....#..',
    '####...',
    '#####..',
    '######.',
    '#####..',
    '#####..',
    '#####..',
  ];
  const cells = shore.flatMap((row, y) =>
    row.split('').flatMap((cell, x) => (cell === '#' ? [`${x}:${y}`] : []))
  );
  const result = search([sketch])(
    [region({ shape: 'outline', width: 7, length: 9, cells })],
    null
  );
  expect(result?.lines[0]?.matches[0]?.overlap ?? 0).toBeCloseTo(0.8643, 3);
});

test('boxes never match other shapes, including drawn partial searches', () => {
  for (const mode of ['full', 'partial'] as const) {
    const drawing = [1];
    expect(
      search([{ ...flat, shape: 'box', drawing }], mode)(
        [region({ width: 1, length: 1 })],
        null
      )
    ).toBeNull();
    expect(
      search([{ ...flat, drawing }], mode)(
        [region({ shape: 'box', width: 1, length: 1 })],
        null
      )
    ).toBeNull();
    expect(
      search([{ ...flat, shape: 'box', drawing }], mode)(
        [region({ shape: 'box', width: 1, length: 1 })],
        null
      )?.matched
    ).toBe(1);
  }
});
