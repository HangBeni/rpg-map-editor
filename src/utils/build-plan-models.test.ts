import { afterAll, afterEach, expect, spyOn, test } from 'bun:test';
import { rejects } from 'node:assert/strict';

import type { BuildPiece } from '@/db/schemas/map-build-plan/validation';
import type { ModelAssetInfo } from '@/trpc/routers/bill-of-materials';

import { groupBuildPieces, loadModelGeometry } from './build-plan-models';
import { buildPieceStlBlob } from './build-plan-stl';

const piece: BuildPiece = {
  id: 'piece',
  name: 'Door',
  assetId: 'source',
  x: 0,
  y: 0,
  width: 1,
  length: 1,
  rotation: 0,
  scale: 1,
};
const asset: ModelAssetInfo = {
  id: 'source',
  url: 'https://example.test/model.glb',
  mimeType: 'model/gltf-binary',
  width: null,
  depth: null,
  height: null,
  fillsX: false,
  fillsY: false,
};
const fetchModel = spyOn(globalThis, 'fetch');
afterEach(() => fetchModel.mockReset());
afterAll(() => fetchModel.mockRestore());

// Two nodes share one triangle but are placed three units apart.
function sharedMeshGlb() {
  const vertices = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const json = JSON.stringify({
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0, 1] }],
    nodes: [{ mesh: 0 }, { mesh: 0, translation: [3, 0, 0] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    buffers: [{ byteLength: vertices.byteLength }],
    bufferViews: [{ buffer: 0, byteLength: vertices.byteLength }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [0, 0, 0],
        max: [1, 1, 0],
      },
    ],
  });
  const encoded = new TextEncoder().encode(
    json.padEnd(Math.ceil(json.length / 4) * 4)
  );
  const bytes = new Uint8Array(28 + encoded.length + vertices.byteLength);
  const header = new DataView(bytes.buffer);
  header.setUint32(0, 0x46546c67, true);
  header.setUint32(4, 2, true);
  header.setUint32(8, bytes.length, true);
  header.setUint32(12, encoded.length, true);
  header.setUint32(16, 0x4e4f534a, true);
  bytes.set(encoded, 20);
  header.setUint32(20 + encoded.length, vertices.byteLength, true);
  header.setUint32(24 + encoded.length, 0x004e4942, true);
  bytes.set(new Uint8Array(vertices.buffer), 28 + encoded.length);
  return new Response(bytes);
}

test('groups only the same imported source and printed size', () => {
  const groups = groupBuildPieces([
    piece,
    { ...piece, id: 'moved', x: 4, rotation: 90 },
    { ...piece, id: 'large', width: 2, length: 2 },
    { ...piece, id: 'scaled', scale: 2 },
    { ...piece, id: 'other-source', assetId: 'other' },
  ]);
  expect(
    groups.map(({ size, count, piece }) => [piece.assetId, size, count])
  ).toEqual([
    ['source', 1, 2],
    ['source', 2, 2],
    ['other', 1, 1],
  ]);
});

test('keeps separate transforms for nodes sharing GLB geometry', async () => {
  fetchModel.mockResolvedValue(sharedMeshGlb());
  const model = await loadModelGeometry(asset);
  expect(model).not.toBeNull();
  try {
    const positions = model!.geometry.getAttribute('position');
    expect(model!.triangles).toBe(2);
    expect(positions.getX(0)).toBeCloseTo(-0.5);
    expect(positions.getX(3)).toBeCloseTo(0.25);
  } finally {
    model?.dispose();
  }
});

test('rejects failed model downloads instead of exporting an empty STL', async () => {
  fetchModel.mockResolvedValue(new Response(null, { status: 404 }));
  await rejects(
    buildPieceStlBlob(piece, asset, 25),
    /Model could not be loaded/
  );
});

test('exports all triangles at the requested size', async () => {
  fetchModel.mockResolvedValue(sharedMeshGlb());
  const blob = await buildPieceStlBlob({ ...piece, scale: 2 }, asset, 25);
  const data = new DataView(await blob.arrayBuffer());
  expect(data.getUint32(80, true)).toBe(2);
  expect(blob.size).toBe(84 + 2 * 50);
  expect(data.getFloat32(96, true)).toBeCloseTo(-25);
  expect(data.getFloat32(146, true)).toBeCloseTo(12.5);
});
