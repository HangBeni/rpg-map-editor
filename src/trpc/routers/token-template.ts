import { and, asc, count, desc, eq, ilike, isNull, or } from 'drizzle-orm';

import { db } from '@/db';
import { asset, tokenTemplate, tokenTemplateWithAssetCols } from '@/db/schema';
import {
  type TokenTableSortColumn,
  tokenTemplateListInputSchema,
} from '@/utils/schemas/browsing';

import { protectedProcedure, router } from '../init';

const sortableTokenTemplateColumns = {
  id: tokenTemplate.id,
  name: tokenTemplate.name,
  description: tokenTemplate.description,
  createdAt: tokenTemplate.createdAt,
  updatedAt: tokenTemplate.updatedAt,
} satisfies Record<
  TokenTableSortColumn,
  (typeof tokenTemplate)[TokenTableSortColumn]
>;

export const tokenTemplateRouter = router({
  list: protectedProcedure
    .input(tokenTemplateListInputSchema)
    .query(async ({ ctx: { auth }, input }) => {
      const cursor = input.cursor ?? 0;
      const trimmedSearch = input.search.trim();
      const searchPattern = `%${trimmedSearch}%`;
      const accessibleTemplates = or(
        eq(tokenTemplate.createdBy, auth.user.id),
        isNull(tokenTemplate.createdBy)
      );
      const where = and(
        accessibleTemplates,
        trimmedSearch
          ? or(
              ilike(tokenTemplate.name, searchPattern),
              ilike(tokenTemplate.id, searchPattern),
              ilike(tokenTemplate.description, searchPattern)
            )
          : undefined
      );
      const orderBy = input.sorting.map((sortingRule) => {
        const column = sortableTokenTemplateColumns[sortingRule.id];
        return sortingRule.desc ? desc(column) : asc(column);
      });

      orderBy.push(desc(tokenTemplate.updatedAt), asc(tokenTemplate.id));

      const [total] = await db
        .select({ totalRowCount: count() })
        .from(tokenTemplate)
        .where(where);

      const data = await db
        .select(tokenTemplateWithAssetCols)
        .from(tokenTemplate)
        .leftJoin(asset, eq(tokenTemplate.iconAssetId, asset.id))
        .where(where)
        .orderBy(...orderBy)
        .limit(input.limit)
        .offset(cursor);

      const totalRowCount = Number(total?.totalRowCount ?? 0);
      const nextCursor =
        cursor + data.length < totalRowCount ? cursor + data.length : undefined;

      return {
        data,
        nextCursor,
        meta: {
          totalRowCount,
        },
      };
    }),
});
