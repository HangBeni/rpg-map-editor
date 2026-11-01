import z from 'zod';

export const syncListenInputSchema = z.object({
  mapId: z.string().min(1).optional(),
  templateId: z.string().min(1).optional(),
  clientId: z.string().uuid().optional(),
});

export const syncSetTemplateEditingSchema = z.object({
  templateId: z.string().min(1),
  clientId: z.string().uuid().optional(),
  editing: z.boolean(),
  fields: z.array(z.string().min(1).max(64)).max(8).default([]),
});
