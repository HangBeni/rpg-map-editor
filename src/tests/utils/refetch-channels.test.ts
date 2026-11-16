import { expect, test } from 'bun:test';

import { getRefetchMapId, RefetchChannel } from '@/utils/refetch-channels';

test('recognizes each map channel and rejects malformed or global channels', () => {
  for (const channel of Object.values(RefetchChannel)) {
    if (typeof channel === 'function') {
      expect(getRefetchMapId(channel('map-1'))).toBe('map-1');
    } else {
      expect(getRefetchMapId(channel)).toBeNull();
    }
  }
  for (const channel of [
    'map::tokens',
    'map:map-1:unknown',
    'map:map-1:tokens:extra',
    'presence:map-1',
  ]) {
    expect(getRefetchMapId(channel)).toBeNull();
  }
});
