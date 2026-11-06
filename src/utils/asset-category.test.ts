import { expect, test } from 'bun:test';

import { getS3Key } from '@/storage/object-key';

import { ASSET_UPLOAD_FOLDERS, getAssetCategory } from './asset-category';

test('upload folders keep their persisted paths and picker categories', () => {
  expect(ASSET_UPLOAD_FOLDERS).toEqual({
    tiles: { prefix: 'assets/tiles/', category: 'tile' },
    tokens: { prefix: 'assets/tokens/', category: 'token' },
    backgrounds: { prefix: 'assets/backgrounds/', category: 'background' },
    models: { prefix: 'assets/models/', category: 'model' },
    audio: { prefix: 'assets/audio/', category: 'audio' },
    gmHelpers: { prefix: 'assets/gmhelper/', category: 'gmHelper' },
  });
});

test.each([
  ['assets/tiles/image.png', ['tile']],
  ['assets/tokens/image.png', ['token']],
  ['assets/backgrounds/image.png', ['background']],
  ['assets/models/piece.glb', ['model']],
  ['assets/audio/music.mp3', ['audio']],
  ['assets/gmhelper/note.txt', ['gmHelper']],
  ['assets/tokens/original_manipulation/crop.png', ['token']],
  ['tiles/legacy.png', ['tile']],
  ['tiles/legacy/layer.png', ['tile']],
  ['models/legacy.stl', ['model']],
  ['gm-helpers/legacy.mp3', ['gmHelper']],
  ['assets/legacy.png', ['token', 'background']],
  ['assets/original_manipulation/crop.png', ['token', 'background']],
  ['assets/tokens-extra/image.png', ['token', 'background']],
  ['avatars/user/image.png', []],
  ['unknown/image.png', []],
] as const)('classify stored key %s', (key, categories) => {
  expect(getAssetCategory(`s3://bucket/${key}`)).toEqual([...categories]);
});

test.each([
  '',
  'assets/tokens/image.png',
  'https://storage.example/bucket/assets/tokens/image.png',
  's3://bucket/',
  's3:///assets/tokens/image.png',
])('reject non-storage or incomplete URI %s', (url) => {
  expect(getS3Key(url)).toBeNull();
  expect(getAssetCategory(url)).toEqual([]);
});

test('extract keys without decoding or treating the bucket as authorization', () => {
  expect(getS3Key('s3://another-bucket/assets/tokens/a%20b.png')).toBe(
    'assets/tokens/a%20b.png'
  );
});
