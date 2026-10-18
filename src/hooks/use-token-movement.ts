import { useLayoutEffect, useRef } from 'react';

import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import { getTokenFogClipPath } from '@/utils/map-fog';
import { getTokenGridSize } from '@/utils/token-instance';
import { getTokenMovementFrame } from '@/utils/token-movement';

export function useTokenMovement(
  token: PlacedToken,
  cellSize: number,
  hiddenFog?: ReadonlySet<string>
) {
  const elementRef = useRef<HTMLDivElement>(null);
  const positionRef = useRef({ x: token.posX, y: token.posY });
  const { posX, posY } = token;
  const gridSize = getTokenGridSize(token.metadata);

  useLayoutEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    const from = positionRef.current;
    const to = { x: posX, y: posY };
    const started = performance.now();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    const paint = (now: number) => {
      const position = getTokenMovementFrame(
        { from, to },
        reducedMotion.matches ? Infinity : now - started
      );
      positionRef.current = position;
      // Keep frame updates out of React and clip at the displayed position.
      element.style.transform = `translate(${(position.x - posX) * cellSize}px, ${(position.y - posY) * cellSize}px)`;
      element.style.clipPath = hiddenFog
        ? (getTokenFogClipPath(
            { posX: position.x, posY: position.y, metadata: { gridSize } },
            hiddenFog,
            cellSize
          ) ?? '')
        : '';
      if (!position.complete) frame = requestAnimationFrame(paint);
    };
    paint(started);
    return () => cancelAnimationFrame(frame);
  }, [posX, posY, cellSize, gridSize, hiddenFog]);

  return elementRef;
}
