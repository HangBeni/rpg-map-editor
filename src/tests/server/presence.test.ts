import { expect, test } from 'bun:test';

import {
  audioReadiness,
  getTemplateLock,
  joinPresence,
  joinTemplatePresence,
  listPresence,
  listTemplatePresence,
  setAudioReady,
  setTemplateEditingState,
} from '@/server/presence';

test('template locks survive one tab closing and release after the editor leaves', () => {
  const templateId = 'presence-regression';
  const leaveFirst = joinTemplatePresence(
    templateId,
    'editor',
    undefined,
    'first'
  );
  const leaveSecond = joinTemplatePresence(
    templateId,
    'editor',
    undefined,
    'second'
  );
  try {
    setTemplateEditingState(templateId, 'editor', 'first', true, ['name']);
    setTemplateEditingState(templateId, 'editor', 'second', true, [
      'description',
    ]);
    expect(listTemplatePresence(templateId)).toEqual([
      { userId: 'editor', editing: true, fields: ['name', 'description'] },
    ]);
    expect(getTemplateLock(templateId, 'editor')).toBeUndefined();
    leaveFirst();
    expect(getTemplateLock(templateId, 'owner')).toBe('editor');
    leaveSecond();
    expect(getTemplateLock(templateId, 'owner')).toBeUndefined();
  } finally {
    leaveFirst();
    leaveSecond();
  }
});

test('map presence deduplicates users while audio readiness tracks each tab', () => {
  const mapId = 'presence-audio';
  const leaveFirst = joinPresence(mapId, 'player', undefined, 'first');
  const leaveSecond = joinPresence(mapId, 'player', undefined, 'second');
  try {
    expect(listPresence(mapId)).toEqual(['player']);
    expect(setAudioReady(mapId, 'player', 'first', 1)).toBe(true);
    expect(audioReadiness(mapId, 1, ['player'])).toEqual({
      total: 2,
      ready: 1,
    });
    expect(audioReadiness(mapId, 2, ['player'])).toEqual({
      total: 2,
      ready: 0,
    });
    leaveSecond();
    expect(listPresence(mapId)).toEqual(['player']);
    expect(audioReadiness(mapId, 1, ['player'])).toEqual({
      total: 1,
      ready: 1,
    });
  } finally {
    leaveFirst();
    leaveSecond();
  }
  expect(listPresence(mapId)).toEqual([]);
});

test('a reconnected template editor can restore its editing state', () => {
  const templateId = 'presence-reconnect';
  const controller = new AbortController();
  joinTemplatePresence(templateId, 'editor', controller.signal, 'client');
  setTemplateEditingState(templateId, 'editor', 'client', true, ['name']);
  controller.abort();
  expect(listTemplatePresence(templateId)).toEqual([]);

  const leave = joinTemplatePresence(templateId, 'editor', undefined, 'client');
  try {
    expect(getTemplateLock(templateId, 'owner')).toBeUndefined();
    setTemplateEditingState(templateId, 'editor', 'client', true, ['name']);
    expect(getTemplateLock(templateId, 'owner')).toBe('editor');
    setTemplateEditingState(templateId, 'editor', 'client', false, []);
    expect(getTemplateLock(templateId, 'owner')).toBeUndefined();
  } finally {
    leave();
  }
});
