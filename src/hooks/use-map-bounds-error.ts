import { useCallback, useState } from 'react';

import { isMapBoundsError } from '@/utils/map-bounds';

export function useMapBoundsError() {
  const [boundsErrorOpen, setBoundsErrorOpen] = useState(false);
  const handleBoundsError = useCallback((error: unknown) => {
    if (!isMapBoundsError(error)) return false;
    setBoundsErrorOpen(true);
    return true;
  }, []);
  const closeBoundsError = useCallback(() => setBoundsErrorOpen(false), []);
  return { boundsErrorOpen, handleBoundsError, closeBoundsError };
}
