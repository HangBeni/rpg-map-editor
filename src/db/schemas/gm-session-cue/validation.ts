import { z } from 'zod';

const sessionId = z.string().min(1);
export const gmSessionIdSchema = z.object({ sessionId });
export const gmCueShowTextSchema = z.object({
  sessionId,
  helperNoteId: z.string().min(1),
  expectedRevision: z.number().int().positive(),
  selectionBasis: z
    .enum(['source', 'reading-v1'])
    .default('source')
    .nonoptional(),
  selectionStart: z.number().int().nonnegative(),
  selectionEnd: z.number().int().positive(),
});
export const gmCueShowMediaSchema = z.object({
  sessionId,
  helperNoteId: z.string().min(1),
  expectedRevision: z.number().int().positive(),
});
export const gmCueAudioControlSchema = z.object({
  sessionId,
  expectedRevision: z.number().int().positive(),
  action: z.enum([
    'pause',
    'resume',
    'stop',
    'start',
    'force',
    'restart',
    'seek',
  ]),
  positionMs: z.number().int().min(0).max(86400000).optional(),
});
export const gmCueAudioReadySchema = gmSessionIdSchema.extend({
  expectedRevision: z.number().int().positive(),
  clientId: z.string().uuid(),
});
export const gmCueClearVisualSchema = gmSessionIdSchema.extend({
  expectedRevision: z.number().int().positive(),
});
export const gmCueNavigateImageSchema = gmSessionIdSchema.extend({
  expectedRevision: z.number().int().positive(),
  direction: z.enum(['prev', 'next']),
});
