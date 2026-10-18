import { describe, expect, test } from 'bun:test';

import { canActOnToken } from './token-instance';

describe('session token ownership', () => {
  test('lending moves player control to the assigned owner', () => {
    const token = { ownerId: 'player-a', visibility: 'public' as const };
    for (const action of ['edit', 'delete'] as const) {
      expect(canActOnToken('play', 'player', token, 'player-a', action)).toBe(
        true
      );
      expect(canActOnToken('play', 'player', token, 'player-b', action)).toBe(
        false
      );
      const reassigned = { ...token, ownerId: 'player-b' };
      expect(
        canActOnToken('play', 'player', reassigned, 'player-a', action)
      ).toBe(false);
      expect(
        canActOnToken('play', 'player', reassigned, 'player-b', action)
      ).toBe(true);
    }
  });

  test('taking back control leaves only GMs and the session owner in control', () => {
    const token = { ownerId: null, visibility: 'public' as const };
    for (const action of ['edit', 'delete'] as const) {
      expect(canActOnToken('play', 'player', token, 'player-a', action)).toBe(
        false
      );
      expect(canActOnToken('play', 'gm', token, 'gm', action)).toBe(true);
      expect(canActOnToken('play', 'owner', token, 'owner', action)).toBe(true);
    }
  });

  test('lending never grants viewer access or reveals hidden tokens', () => {
    const token = { ownerId: 'player-a', visibility: 'public' as const };
    expect(canActOnToken('play', 'viewer', token, 'player-a')).toBe(false);
    expect(canActOnToken('play', undefined, token, 'player-a')).toBe(false);
    expect(
      canActOnToken(
        'play',
        'player',
        { ...token, visibility: 'hidden' },
        'player-a'
      )
    ).toBe(false);
    expect(canActOnToken('play', 'gm', token, 'gm')).toBe(true);
    expect(canActOnToken('play', 'owner', token, 'owner')).toBe(true);
  });
});
