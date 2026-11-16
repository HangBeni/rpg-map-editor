import { expect, test } from 'bun:test';

import {
  getTemplateLock,
  joinTemplatePresence,
  listTemplatePresence,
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
