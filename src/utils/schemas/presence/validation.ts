import z from 'zod';

export const syncListenInputSchema = z.object({
  mapId: z.string().min(1).optional(),
  clientId: z.string().uuid().optional(),
});
