import { expect, test } from 'bun:test';

import type { BuildPiece } from '@/db/schemas/map-build-plan/validation';
import type { InventoryItem } from '@/trpc/routers/asset';
import {
  loadModelGeometry,
  resolvePlanModelAssets,
} from '@/utils/build-plan-models';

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
