import { z } from 'zod';

import { mapListInputSchema } from './browsing';

export const DRAW_SIZE = 10;
export const MAX_SEARCH_PARTS = 12;
export const searchPartSchema = z.object({
  shape: z.enum(['box', 'flat', 'area', 'outline']),
  quantity: z.number().int().nonnegative().max(100_000),
  // Each bit is a column. Omitted trailing rows are empty (including older 8×8 sketches).
  drawing: z
    .array(
      z
        .number()
        .int()
        .min(0)
        .max(2 ** DRAW_SIZE - 1)
    )
    .min(1)
    .max(DRAW_SIZE)
    .optional(),
});
export const bomFiltersSchema = z.object({
  parts: z.array(searchPartSchema).max(MAX_SEARCH_PARTS),
  mode: z.enum(['partial', 'full']),
  includeModelMaps: z.boolean().default(true),
});
export type SearchPart = z.infer<typeof searchPartSchema>;
export type BomFilters = z.infer<typeof bomFiltersSchema>;
export const bomSearchSchema = mapListInputSchema
  .omit({ manageableOnly: true })
  .extend({ filters: bomFiltersSchema });
