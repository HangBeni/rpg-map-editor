import { z } from 'zod';

export const dashboardItemTypeSchema = z.enum(['maps']).catch('maps');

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

export const mapTableSortingSchema = z
  .array(
    z.object({
      id: mapTableSortColumnSchema,
      desc: z.boolean().catch(false).default(false),
    })
  )
  .catch([])
  .default([]);

export const mapBrowsingSearchSchema = z.object({
  search: z
    .string()
    .catch('')
    .default('')
    .transform((value) => value.trim()),
  sorting: mapTableSortingSchema,
  type: dashboardItemTypeSchema.default('maps'),
});

export const mapListInputSchema = z.object({
  cursor: z.number().int().nonnegative().nullish(),
  limit: z.number().int().positive().max(100).catch(5).default(5),
  search: z.string().trim().catch('').default(''),
  sorting: mapTableSortingSchema,
  type: dashboardItemTypeSchema.default('maps'),
});

export type DashboardItemType = z.infer<typeof dashboardItemTypeSchema>;
export type MapBrowsingSearch = z.infer<typeof mapBrowsingSearchSchema>;
export type MapTableSortColumn = z.infer<typeof mapTableSortColumnSchema>;

export const mapBrowsingSearchDefaults = {
  search: '',
  sorting: [],
  type: 'maps',
} satisfies MapBrowsingSearch;

export function isMapTableSortColumn(
  value: string
): value is MapTableSortColumn {
  return mapTableSortColumns.includes(value as MapTableSortColumn);
}
