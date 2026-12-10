import { expect, test } from 'bun:test';

import {
  dispatchRefetch,
  getRefetchMapId,
  isGlobalRefetchChannel,
  isRefetchChannel,
  RefetchChannel,
} from '@/utils/refetch-channels';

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

test('recognizes registered global and map notification channels', () => {
  expect(isGlobalRefetchChannel(RefetchChannel.mapList)).toBe(true);
  expect(isGlobalRefetchChannel(RefetchChannel.mapTokens('map-1'))).toBe(false);
  expect(isRefetchChannel(RefetchChannel.mapTokens('map-1'))).toBe(true);
  expect(isRefetchChannel('map:map-1:unknown')).toBe(false);
  expect(isRefetchChannel('presence:map-1')).toBe(false);
});

test('dispatches one known channel or every handler on reset', () => {
  const calls: string[] = [];
  const handlers = {
    first: () => calls.push('first'),
    second: () => calls.push('second'),
  };
  dispatchRefetch('second', handlers);
  dispatchRefetch('missing', handlers);
  dispatchRefetch('toString', handlers);
  expect(calls).toEqual(['second']);
  dispatchRefetch(null, handlers);
  expect(calls).toEqual(['second', 'first', 'second']);
});
