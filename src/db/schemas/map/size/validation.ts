import { t } from '@lingui/core/macro';

import { getOptimalChunkSize } from '@/utils/tile-data';

export const sizeOptions = [
  { label: t`Small (24x24)`, value: 'S' },
  { label: t`Medium (64x64)`, value: 'M' },
  { label: t`Large (128x128)`, value: 'L' },
];

export function getSizeDimensions(size: 'S' | 'M' | 'L') {
  switch (size) {
    case 'S':
      return {
        width: 24,
        height: 24,
        chunkSize: getOptimalChunkSize({ height: 24, width: 24 }),
      };
    case 'M':
      return {
        width: 64,
        height: 64,
        chunkSize: getOptimalChunkSize({ height: 64, width: 64 }),
      };
    case 'L':
      return {
        width: 128,
        height: 128,
        chunkSize: getOptimalChunkSize({ height: 128, width: 128 }),
      };
    default:
      throw new Error(`Invalid size: ${size}`);
  }
}
