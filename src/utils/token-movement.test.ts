import { describe, expect, test } from 'bun:test';

import { getTokenFogClipPath } from './map-fog';
import { getTokenMovementFeet, getTokenMovementFrame } from './token-movement';

describe('token movement', () => {
  test('counts five feet per orthogonal or diagonal step', () => {
    const from = { x: -2, y: -3 };
    expect(getTokenMovementFeet({ from, to: from })).toBe(0);
    expect(getTokenMovementFeet({ from, to: { x: 1, y: -3 } })).toBe(15);
    expect(getTokenMovementFeet({ from, to: { x: 1, y: 0 } })).toBe(15);
    expect(getTokenMovementFeet({ from, to: { x: 1, y: -2 } })).toBe(15);
  });

  test('moves linearly at six cells per second and stops at the target', () => {
    const movement = { from: { x: -2, y: 1 }, to: { x: 4, y: 1 } };
    expect(getTokenMovementFrame(movement, 0)).toEqual({
      x: -2,
      y: 1,
      complete: false,
    });
    expect(getTokenMovementFrame(movement, 500)).toEqual({
      x: 1,
      y: 1,
      complete: false,
    });
    expect(getTokenMovementFrame(movement, 1500)).toEqual({
      x: 4,
      y: 1,
      complete: true,
    });
    expect(getTokenMovementFrame(movement, Infinity)).toEqual({
      x: 4,
      y: 1,
      complete: true,
    });
  });

  test('retargets from the displayed position and handles stationary tokens', () => {
    const from = getTokenMovementFrame(
      { from: { x: 0, y: 0 }, to: { x: 6, y: 0 } },
      500
    );
    expect(getTokenMovementFrame({ from, to: { x: 3, y: 6 } }, 500)).toEqual({
      x: 3,
      y: 3,
      complete: false,
    });
    expect(getTokenMovementFrame({ from, to: from }, 0)).toEqual({
      x: 3,
      y: 0,
      complete: true,
    });
  });

  test('clips fractional token positions against stationary fog cells', () => {
    const token = { posX: 0.5, posY: 0, metadata: { gridSize: 1 } };
    expect(getTokenFogClipPath(token, new Set(['1:0']), 100)).toBe(
      'path("M-10 -10h50v100h-50Z")'
    );
    expect(getTokenFogClipPath(token, new Set(['0:0', '1:0']), 100)).toBe(
      'inset(50%)'
    );
    expect(getTokenFogClipPath(token, new Set(['2:0']), 100)).toBeUndefined();
    expect(
      getTokenFogClipPath({ ...token, posX: -0.5 }, new Set(['0:0']), 100)
    ).toBe('path("M-10 -10h50v100h-50Z")');
  });
});
