import { expect, test } from 'bun:test';
import sharp from 'sharp';

import { manipulateImage } from '@/server/image-manipulation';
import {
  initialPortrait,
  portraitFrame,
  rotatePortrait,
} from '@/utils/avatar-crop';

test('the initial frame matches a centered, cover-fit profile picture', () => {
  const image = { width: 400, height: 600 };
  expect(portraitFrame(image, initialPortrait).crop).toEqual({
    left: 0,
    top: 100,
    width: 400,
    height: 400,
  });
  const turned = rotatePortrait(initialPortrait, 1);
  expect(portraitFrame(image, turned).crop).toEqual({
    left: 100,
    top: 0,
    width: 400,
    height: 400,
  });
});

test('dragging past an edge never exposes empty space, even after zooming out', () => {
  const image = { width: 513, height: 319 };
  const edit = { ...initialPortrait, x: -900, y: 900, zoom: 200 };
  const { crop, x, y } = portraitFrame(image, edit);
  expect(crop).toEqual({ left: 353, top: 0, width: 160, height: 160 });
  expect(portraitFrame(image, { ...initialPortrait, x, y }).crop).toEqual({
    left: 194,
    top: 0,
    width: 319,
    height: 319,
  });
});

test('turning the portrait keeps the selected pixels in the saved crop', async () => {
  const image = { width: 8, height: 4 };
  const source = await sharp(
    Buffer.from(Array.from({ length: 32 }, (_, i) => i)),
    {
      raw: { ...image, channels: 1 },
    }
  )
    .png()
    .toBuffer();
  const edit = { ...initialPortrait, zoom: 200, x: 2, y: -1 };
  const right = rotatePortrait(edit, 1);
  const left = rotatePortrait(edit, -1);
  expect(rotatePortrait(right, -1)).toEqual(edit);
  for (const [view, expected] of [
    [edit, [17, 18, 25, 26]],
    [right, [25, 17, 26, 18]],
    [left, [18, 26, 17, 25]],
    [rotatePortrait(right, 1), [26, 25, 18, 17]],
  ] as const) {
    const { crop } = portraitFrame(image, view);
    const result = await manipulateImage(source, view.rotation, crop);
    const pixels = await sharp(result).extractChannel(0).raw().toBuffer();
    expect(pixels).toEqual(Buffer.from(expected));
  }
});
