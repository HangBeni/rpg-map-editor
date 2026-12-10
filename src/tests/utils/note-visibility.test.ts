import { expect, test } from 'bun:test';

import { canSeeNote } from '@/utils/note-visibility';

test('note visibility respects role, ownership and custom recipients', () => {
  const note = {
    ownerId: 'author',
    visibility: 'gm_only' as const,
    visibilityRules: { userIds: [] as string[] },
  };
  expect(canSeeNote(note, 'owner', 'other')).toBe(true);
  expect(canSeeNote(note, 'gm', 'other')).toBe(true);
  expect(canSeeNote(note, 'player', 'author')).toBe(true);
  expect(canSeeNote(note, 'player', 'other')).toBe(false);
  expect(canSeeNote(note, 'viewer', 'author')).toBe(false);
  expect(
    canSeeNote({ ...note, visibility: 'players' }, 'player', 'other')
  ).toBe(true);
  expect(
    canSeeNote({ ...note, visibility: 'players' }, 'viewer', 'other')
  ).toBe(false);
  const custom = {
    ...note,
    visibility: 'custom' as const,
    visibilityRules: { userIds: ['recipient'] },
  };
  expect(canSeeNote(custom, 'viewer', 'recipient')).toBe(true);
  expect(canSeeNote(custom, 'player', 'other')).toBe(false);
});
