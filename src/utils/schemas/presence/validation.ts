import z from 'zod';

export const presenceMapInputSchema = z.object({
  mapId: z.string().min(1),
});

export const presenceSessionInputSchema = presenceMapInputSchema.extend({
  sessionId: z.string().uuid(),
});

export const syncListenInputSchema = z.object({
  mapId: z.string().min(1).optional(),
});
