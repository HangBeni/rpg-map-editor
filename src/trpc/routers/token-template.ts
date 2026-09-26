import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  or,
  sql,
} from 'drizzle-orm';

import { db } from '@/db';
import { getMapAccessRole } from '@/db/access';
import {
  asset,
  tokenInstance,
  tokenTemplate,
  tokenTemplateWithAssetCols,
} from '@/db/schema';
import { tokenInstanceListSchema } from '@/db/schemas/token-instance/validation';
import {
  type TokenTemplate,
  tokenTemplateDeleteSchema,
  tokenTemplateGetByIdSchema,
  tokenTemplateUpsertSchema,
} from '@/db/schemas/token-template/validation';
import { publishCollectionChange } from '@/server/collection-sync';
import { RefetchChannel } from '@/utils/refetch-channels';
import {
  type TokenTableSortColumn,
  tokenTemplateListInputSchema,
} from '@/utils/schemas/browsing';
import { getReadableTokenVisibilities } from '@/utils/token-instance';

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
const tokenTemplateTypeCategory = sql<string>`(${tokenTemplate.metadata} ->> 'type')`;
const tokenTemplateTagsJson = sql`
  case
    when jsonb_typeof(${tokenTemplate.metadata} #> '{extras,tags}') = 'array'
      then ${tokenTemplate.metadata} #> '{extras,tags}'
    else '[]'::jsonb
  end
`;

function getTokenTemplateTagFilter(tags: string[]) {
  if (tags.length === 0) return undefined;

  const selectedTags = sql.join(
    tags.map((tag) => sql`${tag}`),
    sql`, `
  );

  return sql`
    exists (
      select 1
      from jsonb_array_elements_text(${tokenTemplateTagsJson}) as template_tag(value)
      where btrim(template_tag.value) in (${selectedTags})
    )
  `;
}

function listEditorTemplates(userId: string) {
  return db
    .select(tokenTemplateWithAssetCols)
    .from(tokenTemplate)
    .leftJoin(asset, eq(tokenTemplate.iconAssetId, asset.id))
    .where(
      or(eq(tokenTemplate.createdBy, userId), eq(tokenTemplate.public, true))
    )
    .orderBy(asc(tokenTemplateTypeCategory), asc(tokenTemplate.name));
}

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
          : undefined,
        getTokenTemplateTagFilter(input.tags)
      );
      const orderBy = input.sorting.map((sortingRule) => {
        const column = sortableTokenTemplateColumns[sortingRule.id];
        return sortingRule.desc ? desc(column) : asc(column);
      });
      const tagValue = sql<string>`btrim(template_tag.value)`;

      orderBy.push(desc(tokenTemplate.updatedAt), asc(tokenTemplate.id));

      const [[total], tagRows, data] = await Promise.all([
        db.select({ totalRowCount: count() }).from(tokenTemplate).where(where),
        db
          .selectDistinct({ tag: tagValue })
          .from(tokenTemplate)
          .crossJoinLateral(
            sql`jsonb_array_elements_text(${tokenTemplateTagsJson}) as template_tag(value)`
          )
          .where(and(where, sql`${tagValue} <> ''`))
          .orderBy(asc(tagValue)),
        db
          .select(tokenTemplateWithAssetCols)
          .from(tokenTemplate)
          .leftJoin(asset, eq(tokenTemplate.iconAssetId, asset.id))
          .where(where)
          .orderBy(...orderBy)
          .limit(input.limit)
          .offset(cursor),
      ]);

      const totalRowCount = Number(total?.totalRowCount ?? 0);
      const nextCursor =
        cursor + data.length < totalRowCount ? cursor + data.length : undefined;

      return {
        data,
        nextCursor,
        meta: {
          tags: tagRows.map(({ tag }) => tag),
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
          message: i18n.t(msg`Token template not found`),
        });
      }

      return template;
    }),
  listForEditor: protectedProcedure.query(({ ctx: { auth } }) =>
    listEditorTemplates(auth.user.id)
  ),
  listReferencedByMap: protectedProcedure
    .input(tokenInstanceListSchema)
    .query(async ({ ctx: { auth, i18n }, input }) => {
      const accessRole = await getMapAccessRole(input.mapId, auth.user.id);
      if (!accessRole) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(msg`You do not have access to this map`),
        });
      }

      return db
        .selectDistinct(tokenTemplateWithAssetCols)
        .from(tokenInstance)
        .innerJoin(
          tokenTemplate,
          eq(tokenInstance.templateId, tokenTemplate.id)
        )
        .leftJoin(asset, eq(tokenTemplate.iconAssetId, asset.id))
        .where(
          and(
            eq(tokenInstance.mapId, input.mapId),
            inArray(
              tokenInstance.visibility,
              getReadableTokenVisibilities(accessRole)
            )
          )
        );
    }),
  getAllWithCategories: protectedProcedure.query(async ({ ctx: { auth } }) => {
    const category = tokenTemplateTypeCategory;
    const templates = await db
      .select({
        category,
        templates: sql<TokenTemplate[]>`jsonb_agg(jsonb_build_object(
          'id', ${tokenTemplate.id},
          'name', ${tokenTemplate.name},
          'description', ${tokenTemplate.description},
          'iconAssetId', ${tokenTemplate.iconAssetId},
          'public', ${tokenTemplate.public},
          'metadata', ${tokenTemplate.metadata},
          'createdBy', ${tokenTemplate.createdBy},
          'modifiedBy', ${tokenTemplate.modifiedBy},
          'createdAt', ${tokenTemplate.createdAt},
          'updatedAt', ${tokenTemplate.updatedAt}
        ))`,
        count: count(),
      })
      .from(tokenTemplate)
      .groupBy(category)
      .where(
        or(
          eq(tokenTemplate.createdBy, auth.user.id),
          eq(tokenTemplate.public, true)
        )
      );

    const categorizedTemplates: Record<string, typeof templates> = {};
    const uncategorizedTemplates: typeof templates = [];

    for (const row of templates) {
      const category = row.category || 'Uncategorized';
      if (category === 'Uncategorized') {
        uncategorizedTemplates.push(row);
      } else {
        if (!categorizedTemplates[category]) {
          categorizedTemplates[category] = [];
        }
        categorizedTemplates[category].push(row);
      }
    }

    return {
      categorized: categorizedTemplates,
      uncategorized: uncategorizedTemplates,
    };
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
          metadata: input.metadata,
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
            metadata: input.metadata,
            modifiedBy: auth.user.id,
          },
          setWhere: eq(tokenTemplate.createdBy, auth.user.id),
        })
        .returning({ id: tokenTemplate.id });

      if (!template) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: ctx.i18n.t(msg`Only template owners can edit templates`),
        });
      }

      publishCollectionChange(RefetchChannel.tokenTemplateList);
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
          message: ctx.i18n.t(msg`Only template owners can delete templates`),
        });
      }

      publishCollectionChange(RefetchChannel.tokenTemplateList);
      return result[0];
    }),
});
