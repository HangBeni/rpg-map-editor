import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  ne,
  or,
  sql,
} from 'drizzle-orm';

import { db } from '@/db';
import { getMapAccessRole } from '@/db/access';
import {
  asset,
  map,
  tokenInstance,
  tokenTemplate,
  tokenTemplateWithAssetCols,
} from '@/db/schema';
import { tokenInstanceListSchema } from '@/db/schemas/token-instance/validation';
import {
  type TokenTemplate,
  type TokenTemplateWithAsset,
  tokenTemplateDeleteSchema,
  tokenTemplateGetByIdSchema,
  tokenTemplateUpsertSchema,
} from '@/db/schemas/token-template/validation';
import { publishCollectionChange } from '@/server/collection-sync';
import { getPresignedUrl, getS3Key } from '@/storage/minio';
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

async function resolveIconUrl(
  template: TokenTemplateWithAsset
): Promise<TokenTemplateWithAsset> {
  const key = template.iconAsset && getS3Key(template.iconAsset.url);
  if (!key || !template.iconAsset) return template;
  return {
    ...template,
    iconAsset: { ...template.iconAsset, url: await getPresignedUrl(key) },
  };
}

async function listEditorTemplates(userId: string) {
  const templates = await db
    .select(tokenTemplateWithAssetCols)
    .from(tokenTemplate)
    .leftJoin(asset, eq(tokenTemplate.iconAssetId, asset.id))
    .where(
      or(eq(tokenTemplate.createdBy, userId), eq(tokenTemplate.public, true))
    )
    .orderBy(asc(tokenTemplateTypeCategory), asc(tokenTemplate.name));
  return Promise.all(templates.map(resolveIconUrl));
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
      const visibilityFilter =
        input.visibility === 'all'
          ? undefined
          : input.visibility === 'public'
            ? eq(tokenTemplate.public, true)
            : input.visibility === 'owned'
              ? eq(tokenTemplate.createdBy, auth.user.id)
              : and(
                  eq(tokenTemplate.public, true),
                  ne(tokenTemplate.createdBy, auth.user.id)
                );
      const typeFilter =
        input.type === 'all'
          ? undefined
          : sql`${tokenTemplateTypeCategory} = ${input.type}`;
      const where = and(
        userTemplate,
        visibilityFilter,
        typeFilter,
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
        data: await Promise.all(data.map(resolveIconUrl)),
        nextCursor,
        meta: {
          tags: tagRows.map(({ tag }) => tag),
          totalRowCount,
        },
      };
    }),
  listTags: protectedProcedure.query(async ({ ctx: { auth } }) => {
    const userTemplate = or(
      eq(tokenTemplate.createdBy, auth.user.id),
      eq(tokenTemplate.public, true)
    );
    const tagValue = sql<string>`btrim(template_tag.value)`;
    const rows = await db
      .selectDistinct({ tag: tagValue })
      .from(tokenTemplate)
      .crossJoinLateral(
        sql`jsonb_array_elements_text(${tokenTemplateTagsJson}) as template_tag(value)`
      )
      .where(and(userTemplate, sql`${tagValue} <> ''`))
      .orderBy(asc(tagValue));
    return rows.map(({ tag }) => tag);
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

      return resolveIconUrl(template);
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

      const templates = await db
        .selectDistinct(tokenTemplateWithAssetCols)
        .from(tokenInstance)
        .innerJoin(map, eq(map.id, tokenInstance.mapId))
        .innerJoin(
          tokenTemplate,
          eq(tokenInstance.templateId, tokenTemplate.id)
        )
        .leftJoin(asset, eq(tokenTemplate.iconAssetId, asset.id))
        .where(
          and(
            eq(tokenInstance.mapId, input.mapId),
            accessRole === 'player'
              ? or(
                  eq(map.kind, 'saved'),
                  eq(tokenInstance.ownerId, auth.user.id)
                )
              : undefined,
            inArray(
              tokenInstance.visibility,
              getReadableTokenVisibilities(accessRole)
            )
          )
        );
      return Promise.all(templates.map(resolveIconUrl));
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
      if (input.iconAssetId) {
        const [icon] = await db
          .select({ id: asset.id })
          .from(asset)
          .where(
            and(
              eq(asset.id, input.iconAssetId),
              or(
                eq(asset.createdBy, auth.user.id),
                exists(
                  db
                    .select({ id: tokenTemplate.id })
                    .from(tokenTemplate)
                    .where(
                      and(
                        eq(tokenTemplate.iconAssetId, asset.id),
                        or(
                          eq(tokenTemplate.createdBy, auth.user.id),
                          eq(tokenTemplate.public, true)
                        )
                      )
                    )
                )
              ),
              eq(asset.type, 'image')
            )
          );
        if (!icon)
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: ctx.i18n.t(msg`Asset not found`),
          });
      }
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
            iconAssetId: input.iconAssetId,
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
