import { expect, spyOn, test } from 'bun:test';

import type { BuildPiece } from '@/db/schemas/map-build-plan/validation';
import type { ModelAssetInfo } from '@/trpc/routers/bill-of-materials';

import { groupBuildPieces } from './build-plan-models';
import { buildPieceStlBlob } from './build-plan-stl';

test('exports piece stretch without changing the source or other pieces', async () => {
  const piece: BuildPiece = {
    id: 'piece',
    name: 'Model',
    assetId: 'model',
    x: 0,
    y: 0,
    width: 1,
    length: 1,
    rotation: 0,
    scale: 1,
  };
  const asset: ModelAssetInfo = {
    id: 'model',
    url: 'https://example.test/model.stl',
    mimeType: 'model/stl',
    width: null,
    depth: null,
    height: null,
    fillsX: false,
    fillsY: false,
  };
  const stretched = { ...piece, id: 'stretched', fillsY: true };
  const source =
    'solid model\nfacet normal 0 1 0\nouter loop\nvertex 0 0 0\nvertex 2 0 0\nvertex 0 1 1\nendloop\nendfacet\nendsolid model';
  const fetchModel = spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(new Response(source))
    .mockResolvedValueOnce(new Response(source));
  try {
    const original = new DataView(
      await (await buildPieceStlBlob(piece, asset, 25)).arrayBuffer()
    );
    const changed = new DataView(
      await (await buildPieceStlBlob(stretched, asset, 25)).arrayBuffer()
    );
    // The third vertex's Z coordinate expands from half a cell to a full cell.
    expect(original.getFloat32(128, true)).toBeCloseTo(6.25);
    expect(changed.getFloat32(128, true)).toBeCloseTo(12.5);
    expect(asset.fillsY).toBe(false);
    expect(piece.fillsY).toBeUndefined();
    expect(groupBuildPieces([piece, stretched])).toHaveLength(2);
  } finally {
    fetchModel.mockRestore();
  }
});
