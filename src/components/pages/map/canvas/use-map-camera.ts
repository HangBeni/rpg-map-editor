import { useCallback, useState } from 'react';

import type { MapFocusRequest, MapViewRequest } from './map-canvas-types';

/**
 * Owns the camera request state the canvas animates toward. Every "jump to
 * focus / fit" trigger (sidebar note, token, fog group, toolbar) calls one of
 * these instead of hand-building a `{ nonce, ... }` request.
 */
export function useMapCamera() {
  const [focusRequest, setFocusRequest] = useState<MapFocusRequest | null>(
    null
  );
  const [viewRequest, setViewRequest] = useState<MapViewRequest | null>({
    nonce: 0,
    kind: 'fit',
  });

  const focusAt = useCallback((x: number, y: number) => {
    setFocusRequest({ nonce: Date.now(), x, y });
  }, []);

  const fit = useCallback(() => {
    setViewRequest({ nonce: Date.now(), kind: 'fit' });
  }, []);

  return { focusRequest, viewRequest, focusAt, fit };
}
