import { z } from 'zod';

export const MAP_FETCH_SIZE = 10;
export const TOKEN_FETCH_SIZE = 10;

export const dashboardItemTypes = ['maps', 'tokens'] as const;
export const dashboardItemTypeSchema = z.enum(dashboardItemTypes);
export const dashboardItemTypesSchema = z
  .array(dashboardItemTypeSchema)
  .catch([...dashboardItemTypes])
  .default([...dashboardItemTypes]);

export const mapTableSortColumns = [
  'id',
  'name',
  'width',
  'height',
  'chunkSize',
  'public',
  'createdAt',
  'updatedAt',
] as const;

export const mapTableSortColumnSchema = z.enum(mapTableSortColumns);

export const tokenTableSortColumns = [
  'id',
  'name',
  'description',
  'createdAt',
  'updatedAt',
] as const;

export const tokenTableSortColumnSchema = z.enum(tokenTableSortColumns);

export const mapTableSortingSchema = z
  .array(
    z.object({
      id: mapTableSortColumnSchema,
      desc: z.boolean().catch(false).default(false),
    })
  )
  .catch([])
  .default([]);

export const tokenTableSortingSchema = z
  .array(
    z.object({
      id: tokenTableSortColumnSchema,
      desc: z.boolean().catch(false).default(false),
    })
  )
  .catch([])
  .default([]);

const tokenTemplateTagFilterSchema = z
  .array(z.string().trim())
  .catch([])
  .default([])
  .transform((tags) =>
    Array.from(new Set(tags.filter((tag) => tag.length > 0)))
  );

export const mapBrowsingSearchSchema = z.object({
  mapSearch: z.string().trim().catch('').default(''),
  mapSorting: mapTableSortingSchema,
  types: dashboardItemTypesSchema,
  limit: z
    .number()
    .int()
    .positive()
    .catch(MAP_FETCH_SIZE)
    .default(MAP_FETCH_SIZE),
});

export const tokenBrowsingSearchSchema = z.object({
  tokenSearch: z.string().trim().catch('').default(''),
  tokenSorting: tokenTableSortingSchema,
  types: dashboardItemTypesSchema,
  limit: z
    .number()
    .int()
    .positive()
    .catch(TOKEN_FETCH_SIZE)
    .default(TOKEN_FETCH_SIZE),
});

export const itemVisibilityValues = [
  'all',
  'public',
  'owned',
  'shared',
] as const;
export const itemVisibilitySchema = z
  .enum(itemVisibilityValues)
  .catch('all')
  .default('all');

export const mapListInputSchema = z.object({
  manageableOnly: z.boolean().optional(),
  cursor: z.number().int().nonnegative().nullish(),
  limit: z.number().int().positive().max(100).catch(5).default(5),
  search: z.string().trim().catch('').default(''),
  sorting: mapTableSortingSchema,
  visibility: itemVisibilitySchema,
});

export const tokenTemplateTypeFilterValues = [
  'all',
  'character',
  'npc',
  'monster',
  'neutral',
] as const;
export const tokenTemplateTypeFilterSchema = z
  .enum(tokenTemplateTypeFilterValues)
  .catch('all')
  .default('all');

export const tokenTemplateListInputSchema = z.object({
  cursor: z.number().int().nonnegative().nullish(),
  limit: z.number().int().positive().max(100).catch(5).default(5),
  search: z.string().trim().catch('').default(''),
  sorting: tokenTableSortingSchema,
  tags: tokenTemplateTagFilterSchema,
  type: tokenTemplateTypeFilterSchema,
  visibility: itemVisibilitySchema,
});

export type DashboardItemType = z.infer<typeof dashboardItemTypeSchema>;
export type MapBrowsingSearch = z.infer<typeof mapBrowsingSearchSchema>;
export type TokenBrowsingSearch = z.infer<typeof tokenBrowsingSearchSchema>;
export type MapTableSortColumn = z.infer<typeof mapTableSortColumnSchema>;
export type TokenTableSortColumn = z.infer<typeof tokenTableSortColumnSchema>;
export type ItemVisibility = z.infer<typeof itemVisibilitySchema>;
export type TokenTemplateTypeFilter = z.infer<
  typeof tokenTemplateTypeFilterSchema
>;

export const mapBrowsingSearchDefaults = {
  mapSearch: '',
  mapSorting: [],
  types: [...dashboardItemTypes],
  limit: MAP_FETCH_SIZE,
} satisfies MapBrowsingSearch;

export const tokenBrowsingSearchDefaults = {
  tokenSearch: '',
  tokenSorting: [],
  types: [...dashboardItemTypes],
  limit: TOKEN_FETCH_SIZE,
} satisfies TokenBrowsingSearch;

export function isMapTableSortColumn(
  value: string
): value is MapTableSortColumn {
  return mapTableSortColumns.includes(value as MapTableSortColumn);
}

export function isTokenTableSortColumn(
  value: string
): value is TokenTableSortColumn {
  return tokenTableSortColumns.includes(value as TokenTableSortColumn);
}
