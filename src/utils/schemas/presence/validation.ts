import z from 'zod';

export const syncListenInputSchema = z.object({
  mapId: z.string().min(1).optional(),
  templateId: z.string().min(1).optional(),
  clientId: z.uuid().optional(),
});

export const syncSetTemplateEditingSchema = z.object({
  templateId: z.string().min(1),
  expectedVersion: z.number().int().positive().optional(),
  clientId: z.uuid().optional(),
  editing: z.boolean(),
  fields: z.array(z.string().min(1).max(64)).max(8).default([]),
});
