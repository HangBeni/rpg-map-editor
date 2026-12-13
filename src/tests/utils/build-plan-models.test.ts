import { setupI18n } from '@lingui/core';
import { expect, test } from 'bun:test';

import type { BuildPiece } from '@/db/schemas/map-build-plan/validation';
import type { InventoryItem } from '@/trpc/routers/asset';
import { computeBom } from '@/utils/bill-of-materials';
import {
  loadModelGeometry,
  resolvePlanModelAssets,
} from '@/utils/build-plan-models';
import {
  getModelTextRows,
  withModelPlacements,
} from '@/utils/build-region-groups';

test('a draft piece loads its inventory model before saving the plan', async () => {
  const stl = `solid triangle
facet normal 0 1 0
outer loop
vertex 0 0 0
vertex 0 0 2
vertex 4 0 0
endloop
endfacet
endsolid triangle`;
  const item: InventoryItem = {
    id: 'draft-model',
    name: null,
    fileName: 'triangle.stl',
    type: 'model',
    mimeType: 'model/stl',
    category: ['model'],
    createdAt: new Date(),
    mapName: null,
    previewUrl: `data:model/stl,${encodeURIComponent(stl)}`,
    width: null,
    depth: null,
    height: null,
    fillsX: false,
    fillsY: true,
  };
  const piece: BuildPiece = {
    id: 'piece',
    assetId: item.id,
    name: 'Triangle',
    x: 0,
    y: 0,
    width: 1,
    length: 1,
    rotation: 0,
    scale: 1,
  };
  const shared = { ...item, id: 'shared-model', url: 'signed-plan-url' };
  const assets = resolvePlanModelAssets(
    { [shared.id]: shared },
    [piece],
    [item, { ...item, id: 'unplaced' }]
  );
  expect(assets[shared.id]).toBe(shared);
  expect(assets.unplaced).toBeUndefined();
  const model = await loadModelGeometry(assets[item.id]!);
  try {
    expect(model?.triangles).toBe(1);
    expect(model?.geometry.boundingBox?.min.toArray()).toEqual([-0.5, 0, -0.5]);
    expect(model?.geometry.boundingBox?.max.toArray()).toEqual([0.5, 0, 0.5]);
  } finally {
    model?.dispose();
  }
});

const tower: BuildPiece = {
  id: 'one',
  assetId: 'tower',
  name: 'Stone tower',
  x: 0,
  y: 0,
  width: 2,
  length: 3,
  rotation: 0,
  scale: 1,
};

test('a model-only BOM counts placements and copies each footprint and scale separately', () => {
  const bom = withModelPlacements(computeBom([]), [
    tower,
    { ...tower, id: 'two', x: 5, width: 3, length: 2, rotation: 90 },
    { ...tower, id: 'three', width: 4, name: 'Wide\ttower\nmodel' },
    { ...tower, id: 'four', scale: 1.5 },
  ]);
  expect(bom.parts).toBe(4);
  expect(bom.regionCount).toBe(0);
  expect(bom.models[0]?.placements[1]).toMatchObject({
    width: 3,
    length: 2,
    rotation: 90,
  });
  const i18n = setupI18n({ locale: 'en', messages: { en: {} } });
  expect(getModelTextRows(bom.models, 25, i18n)).toEqual([
    'M1\tStone tower\t5 × 7.5 cm\t1\t2',
    'M2\tWide tower model\t10 × 7.5 cm\t1\t1',
    'M3\tStone tower\t5 × 7.5 cm\t1.5\t1',
  ]);
});

test('adding or removing a model keeps region filtering and purchase quantities intact', () => {
  const floor = {
    id: 'floor',
    name: 'Floor',
    shape: 'flat' as const,
    width: 4,
    length: 5,
    x: 0,
    y: 0,
    height: null,
    cells: [],
    reason: '',
    source: null,
  };
  const regions = computeBom(
    [
      { ...floor, disposition: 'included' },
      { ...floor, id: 'draft', disposition: 'review' },
      { ...floor, id: 'hidden', disposition: 'excluded' },
    ],
    { sparePercent: 10 }
  );
  const mixed = withModelPlacements(regions, [tower]);
  expect(mixed.parts).toBe(2);
  expect(mixed.regionCount).toBe(1);
  expect(mixed.recommended).toBe(2);
  expect(withModelPlacements(regions, [])).toEqual({ ...regions, models: [] });
});
