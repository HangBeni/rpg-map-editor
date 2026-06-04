import { TRPCError } from '@trpc/server';
import { and, asc, count, desc, eq, ilike, or } from 'drizzle-orm';

import { db } from '@/db';
import { asset, tokenTemplate, tokenTemplateWithAssetCols } from '@/db/schema';
import {
  tokenTemplateDeleteSchema,
  tokenTemplateGetByIdSchema,
  tokenTemplateUpsertSchema,
} from '@/db/schemas/token-template/validation';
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
      const userTemplate = or(
        eq(tokenTemplate.createdBy, auth.user.id),
        eq(tokenTemplate.public, true)
      );
      const where = and(
        userTemplate,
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
  getById: protectedProcedure
    .input(tokenTemplateGetByIdSchema)
    .query(async ({ ctx: { auth, i18n }, input }) => {
      const [template] = await db
        .select(tokenTemplateWithAssetCols)
        .from(tokenTemplate)
        .leftJoin(asset, eq(tokenTemplate.iconAssetId, asset.id))
        .where(
          and(
            eq(tokenTemplate.id, input.id),
            or(
              eq(tokenTemplate.createdBy, auth.user.id),
              eq(tokenTemplate.public, true)
            )
          )
        )
        .limit(1);

      if (!template) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t('Token template not found'),
        });
      }

      return template;
    }),
  upsert: protectedProcedure
    .input(tokenTemplateUpsertSchema)
    .mutation(async ({ ctx, input }) => {
      const { auth } = ctx;
      const [template] = await db
        .insert(tokenTemplate)
        .values({
          id: input.id,
          name: input.name,
          description: input.description ?? null,
          iconAssetId: input.iconAssetId ?? null,
          public: input.public,
          metadata: input.metadata ?? {},
          createdBy: auth.user.id,
          modifiedBy: auth.user.id,
        })
        .onConflictDoUpdate({
          target: tokenTemplate.id,
          set: {
            name: input.name,
            description: input.description ?? null,
            iconAssetId: input.iconAssetId ?? null,
            public: input.public,
            metadata: input.metadata ?? {},
            modifiedBy: auth.user.id,
          },
          setWhere: eq(tokenTemplate.createdBy, auth.user.id),
        })
        .returning({ id: tokenTemplate.id });

      if (!template) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: ctx.i18n.t('Only template owners can edit templates'),
        });
      }

      return template;
    }),
  delete: protectedProcedure
    .input(tokenTemplateDeleteSchema)
    .mutation(async ({ ctx, input }) => {
      const { auth } = ctx;
      const result = await db
        .delete(tokenTemplate)
        .where(
          and(
            eq(tokenTemplate.id, input.id),
            eq(tokenTemplate.createdBy, auth.user.id)
          )
        )
        .returning({ id: tokenTemplate.id });

      if (result.length === 0) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: ctx.i18n.t('Only template owners can delete templates'),
        });
      }

      return result[0];
    }),
});
