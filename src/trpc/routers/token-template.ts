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
import { createHash } from 'node:crypto';
import z from 'zod';

import { db } from '@/db';
import { getMapAccessRole, getTokenTemplateAccessRole } from '@/db/access';
import { tokenVisibleThroughFog } from '@/db/fog-access';
import {
  asset,
  map,
  tokenInstance,
  tokenTemplate,
  tokenTemplateMember,
  tokenTemplateWithAssetCols,
  user,
} from '@/db/schema';
import type { TokenTemplateRole } from '@/db/schemas/enums/validation';
import { tokenInstanceMapListSchema } from '@/db/schemas/token-instance/validation';
import { tokenTemplateMemberDeleteSchema } from '@/db/schemas/token-template-member/validation';
import { tokenTemplateMetadataSchema } from '@/db/schemas/token-template/metadata/validation';
import {
  type TokenTemplate,
  type TokenTemplateWithAsset,
  tokenTemplateDeleteSchema,
  tokenTemplateGetByIdSchema,
  tokenTemplateShareInputSchema,
  tokenTemplateUpsertSchema,
} from '@/db/schemas/token-template/validation';
import { publishCollectionChange } from '@/server/collection-sync';
import {
  assertInventoryPortraits,
  getInventoryPortraitIds,
} from '@/server/inventory-portraits';
import { getTemplateLock } from '@/server/presence';
import {
  fetchTokenCatalogEntry,
  fetchTokenCatalogIndex,
  TokenCatalogEntryNotFoundError,
} from '@/server/token-import-catalog';
import { getPresignedUrl, getS3Key } from '@/storage/minio';
import { RefetchChannel } from '@/utils/refetch-channels';
import {
  type TokenTableSortColumn,
  tokenTemplateListInputSchema,
} from '@/utils/schemas/browsing';
import {
  MAX_TOKEN_IMPORT_BYTES,
  MAX_TOKEN_IMPORT_TEMPLATES,
  parseTokenImport,
} from '@/utils/token-import';
import {
  tokenCatalogCategories,
  tokenCatalogIdPattern,
} from '@/utils/token-import/srd';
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

const tokenImportErrors = {
  'invalid-json': msg`The file is not valid JSON.`,
  unsupported: msg`No supported tokens or items were found in this file.`,
  'too-large': msg`The JSON file is too large to import.`,
  'too-many': msg`The file contains too many tokens to import at once.`,
};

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

const templateMemberExists = (userId: string) =>
  exists(
    db
      .select({ id: tokenTemplateMember.templateId })
      .from(tokenTemplateMember)
      .where(
        and(
          eq(tokenTemplateMember.templateId, tokenTemplate.id),
          eq(tokenTemplateMember.userId, userId)
        )
      )
  );

const templateEditorExists = (userId: string) =>
  exists(
    db
      .select({ id: tokenTemplateMember.templateId })
      .from(tokenTemplateMember)
      .where(
        and(
          eq(tokenTemplateMember.templateId, tokenTemplate.id),
          eq(tokenTemplateMember.userId, userId),
          eq(tokenTemplateMember.role, 'editor')
        )
      )
  );

export async function resolveIconUrl(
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
      or(
        eq(tokenTemplate.createdBy, userId),
        eq(tokenTemplate.public, true),
        templateMemberExists(userId)
      )
    )
    .orderBy(asc(tokenTemplateTypeCategory), asc(tokenTemplate.name));
  return Promise.all(templates.map(resolveIconUrl));
}

export const tokenTemplateRouter = router({
  list: protectedProcedure
    .meta({
      openapi: {
        tags: ['Token Template'],
        method: 'GET',
        path: '/token-template/list',
      },
    })
    .input(tokenTemplateListInputSchema)
    .query(async ({ ctx: { auth }, input }) => {
      const cursor = input.cursor ?? 0;
      const trimmedSearch = input.search.trim();
      const searchPattern = `%${trimmedSearch}%`;
      const userTemplate = or(
        eq(tokenTemplate.createdBy, auth.user.id),
        eq(tokenTemplate.public, true),
        templateMemberExists(auth.user.id)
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
  listTags: protectedProcedure
    .meta({
      openapi: {
        tags: ['Token Template'],
        method: 'GET',
        path: '/token-template/list-tags',
      },
    })
    .query(async ({ ctx: { auth } }) => {
      const userTemplate = or(
        eq(tokenTemplate.createdBy, auth.user.id),
        eq(tokenTemplate.public, true),
        templateMemberExists(auth.user.id)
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
    .meta({
      openapi: {
        tags: ['Token Template'],
        method: 'GET',
        path: '/token-template/get-by-id',
      },
    })
    .input(tokenTemplateGetByIdSchema)
    .query(async ({ ctx: { auth, i18n }, input }) => {
      const [template] = await db
        .select({
          ...tokenTemplateWithAssetCols,
          memberRole: tokenTemplateMember.role,
        })
        .from(tokenTemplate)
        .leftJoin(asset, eq(tokenTemplate.iconAssetId, asset.id))
        .leftJoin(
          tokenTemplateMember,
          and(
            eq(tokenTemplateMember.templateId, tokenTemplate.id),
            eq(tokenTemplateMember.userId, auth.user.id)
          )
        )
        .where(
          and(
            eq(tokenTemplate.id, input.id),
            or(
              eq(tokenTemplate.createdBy, auth.user.id),
              eq(tokenTemplate.public, true),
              templateMemberExists(auth.user.id)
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

      const { memberRole, ...rest } = template;
      const accessRole: TokenTemplateRole =
        template.createdBy === auth.user.id
          ? 'owner'
          : (memberRole ?? 'viewer');

      return {
        ...(await resolveIconUrl(rest)),
        accessRole,
      };
    }),
  listForEditor: protectedProcedure
    .meta({
      openapi: {
        tags: ['Token Template'],
        method: 'GET',
        path: '/token-template/list-for-editor',
      },
    })
    .query(({ ctx: { auth } }) => listEditorTemplates(auth.user.id)),
  listReferencedByMap: protectedProcedure
    .meta({
      openapi: {
        tags: ['Token Template'],
        method: 'GET',
        path: '/token-template/list-referenced-by-map',
      },
    })
    .input(tokenInstanceMapListSchema)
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
            inArray(
              tokenInstance.visibility,
              getReadableTokenVisibilities(accessRole)
            ),
            input.forPreview ? undefined : tokenVisibleThroughFog(accessRole)
          )
        );
      return Promise.all(templates.map(resolveIconUrl));
    }),
  getAllWithCategories: protectedProcedure
    .meta({
      openapi: {
        tags: ['Token Template'],
        method: 'GET',
        path: '/token-template/get-all-with-categories',
      },
    })
    .query(async ({ ctx: { auth } }) => {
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
            eq(tokenTemplate.public, true),
            templateMemberExists(auth.user.id)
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
    .meta({
      openapi: {
        tags: ['Token Template'],
        method: 'POST',
        path: '/token-template/upsert',
      },
    })
    .input(tokenTemplateUpsertSchema)
    .mutation(async ({ ctx, input }) => {
      const { auth } = ctx;
      if (input.id) {
        if (getTemplateLock(input.id, auth.user.id))
          throw new TRPCError({
            code: 'CONFLICT',
            message: ctx.i18n.t(
              msg`This template is being edited by another user. Try again in a moment.`
            ),
          });
      }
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
                          eq(tokenTemplate.public, true),
                          templateMemberExists(auth.user.id)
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
      const changes = {
        name: input.name,
        description: input.description ?? null,
        iconAssetId: input.iconAssetId,
        public: input.public,
        metadata: input.metadata,
        modifiedBy: auth.user.id,
      };
      const canEdit = or(
        eq(tokenTemplate.createdBy, auth.user.id),
        templateEditorExists(auth.user.id)
      );
      const portraitIds = getInventoryPortraitIds(input.metadata);
      const write = async (
        tx: Pick<typeof db, 'select' | 'insert' | 'update'>
      ) => {
        await assertInventoryPortraits(
          tx,
          portraitIds,
          auth.user.id,
          ctx.i18n.t(msg`Asset not found`),
          exists(
            tx
              .select({ id: tokenTemplate.id })
              .from(tokenTemplate)
              .where(
                and(
                  sql`${tokenTemplate.metadata}->'inventory' @> jsonb_build_array(jsonb_build_object('iconAssetId', ${asset.id}))`,
                  or(
                    eq(tokenTemplate.createdBy, auth.user.id),
                    eq(tokenTemplate.public, true),
                    templateMemberExists(auth.user.id)
                  )
                )
              )
          )
        );
        return input.id && input.expectedVersion !== undefined
          ? await tx
              .update(tokenTemplate)
              .set(changes)
              .where(
                and(
                  eq(tokenTemplate.id, input.id),
                  eq(tokenTemplate.version, input.expectedVersion),
                  canEdit
                )
              )
              .returning({
                id: tokenTemplate.id,
                version: tokenTemplate.version,
              })
          : await tx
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
                set: changes,
                setWhere: canEdit,
              })
              .returning({
                id: tokenTemplate.id,
                version: tokenTemplate.version,
              });
      };
      const [template] = await (portraitIds.length
        ? db.transaction(write)
        : write(db));

      if (!template) {
        if (input.id && input.expectedVersion !== undefined) {
          const role = await getTokenTemplateAccessRole(input.id, auth.user.id);
          if (role === 'owner' || role === 'editor')
            throw new TRPCError({
              code: 'CONFLICT',
              message: ctx.i18n.t(
                msg`This template has changed. Reload before saving.`
              ),
            });
        }
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: ctx.i18n.t(msg`Only template owners can edit templates`),
        });
      }

      return template;
    }),
  catalogIndex: protectedProcedure
    .meta({
      openapi: {
        tags: ['Token Template'],
        method: 'GET',
        path: '/token-template/catalog-index',
      },
    })
    .input(z.object({ kind: z.enum(['monster', 'item']) }))
    .query(async ({ ctx, input }) => {
      if (ctx.auth.user.isAnonymous) throw new TRPCError({ code: 'FORBIDDEN' });
      try {
        return await fetchTokenCatalogIndex(input.kind);
      } catch (cause) {
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: ctx.i18n.t(msg`Could not load the 5e catalog.`),
          cause,
        });
      }
    }),
  catalogEntry: protectedProcedure
    .meta({
      openapi: {
        tags: ['Token Template'],
        method: 'GET',
        path: '/token-template/catalog-entry',
      },
    })
    .input(
      z.object({
        category: z.enum(tokenCatalogCategories),
        id: z.string().max(100).regex(tokenCatalogIdPattern),
      })
    )
    .query(async ({ ctx, input }) => {
      if (ctx.auth.user.isAnonymous) throw new TRPCError({ code: 'FORBIDDEN' });
      try {
        return await fetchTokenCatalogEntry(input.category, input.id);
      } catch (cause) {
        if (cause instanceof TokenCatalogEntryNotFoundError) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: ctx.i18n.t(
              msg`That entry is no longer in the 5e catalog.`
            ),
          });
        }
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: ctx.i18n.t(msg`Could not load the 5e catalog entry.`),
          cause,
        });
      }
    }),
  importJson: protectedProcedure
    .meta({
      openapi: {
        tags: ['Token Template'],
        method: 'POST',
        path: '/token-template/import-json',
      },
    })
    .input(
      z.object({
        json: z.string().max(MAX_TOKEN_IMPORT_BYTES),
        requestId: z.ulid(),
        iconAssetIds: z
          .array(z.string().max(80))
          .max(MAX_TOKEN_IMPORT_TEMPLATES)
          .optional(),
        inventoryIconAssetIds: z
          .array(z.array(z.string().max(80)))
          .max(MAX_TOKEN_IMPORT_TEMPLATES)
          .optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (ctx.auth.user.isAnonymous) throw new TRPCError({ code: 'FORBIDDEN' });
      const { id: userId } = ctx.auth.user;
      const result = parseTokenImport(input.json);
      if (!result.ok) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: ctx.i18n.t(tokenImportErrors[result.error]),
        });
      }

      const { iconAssetIds, inventoryIconAssetIds } = input;
      if (
        (iconAssetIds && iconAssetIds.length !== result.templates.length) ||
        (inventoryIconAssetIds &&
          (inventoryIconAssetIds.length !== result.templates.length ||
            inventoryIconAssetIds.some(
              (ids, index) =>
                ids.length !==
                result.templates[index]?.metadata.inventory.length
            )))
      ) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: ctx.i18n.t(msg`Portraits must match the imported entries.`),
        });
      }
      const portraitIds = [
        ...new Set(
          [
            ...(iconAssetIds ?? []),
            ...(inventoryIconAssetIds?.flat() ?? []),
          ].filter((id) => !!id)
        ),
      ];

      // Reusing the request ID for the same file makes a lost response safe to retry.
      const batchKey = createHash('sha256')
        .update(JSON.stringify([userId, input.requestId]))
        .update(input.json)
        .digest('hex');
      const values = result.templates.map((template, index) => ({
        id: `import-${batchKey}-${index}`,
        name: template.name,
        description: template.description,
        iconAssetId: iconAssetIds?.[index] || null,
        metadata: tokenTemplateMetadataSchema.parse({
          ...template.metadata,
          inventory: template.metadata.inventory.map((item, itemIndex) => ({
            ...item,
            iconAssetId: inventoryIconAssetIds?.[index]?.[itemIndex] || null,
          })),
        }),
        public: false,
        createdBy: userId,
        modifiedBy: userId,
      }));
      await db.transaction(async (tx) => {
        await assertInventoryPortraits(
          tx,
          portraitIds,
          userId,
          ctx.i18n.t(msg`Asset not found`)
        );
        const inserted = await tx
          .insert(tokenTemplate)
          .values(values)
          .onConflictDoNothing({ target: tokenTemplate.id })
          .returning({ id: tokenTemplate.id });
        const insertedIds = new Set(inserted.map(({ id }) => id));
        const conflicts = values.filter(({ id }) => !insertedIds.has(id));
        if (!conflicts.length) return;

        const existing = await tx
          .select({
            id: tokenTemplate.id,
            iconAssetId: tokenTemplate.iconAssetId,
            metadata: tokenTemplate.metadata,
          })
          .from(tokenTemplate)
          .where(
            and(
              inArray(
                tokenTemplate.id,
                conflicts.map(({ id }) => id)
              ),
              eq(tokenTemplate.createdBy, userId)
            )
          )
          .orderBy(asc(tokenTemplate.id))
          .for('share');
        const byId = new Map(existing.map((row) => [row.id, row]));
        if (
          conflicts.some((submitted) => {
            const saved = byId.get(submitted.id);
            return (
              !saved ||
              saved.iconAssetId !== submitted.iconAssetId ||
              JSON.stringify(
                saved.metadata.inventory.map((item) => item.iconAssetId ?? null)
              ) !==
                JSON.stringify(
                  submitted.metadata.inventory.map(
                    (item) => item.iconAssetId ?? null
                  )
                )
            );
          })
        ) {
          throw new TRPCError({
            code: 'CONFLICT',
            message: ctx.i18n.t(
              msg`The saved import no longer matches these portraits. Open the saved templates before importing again.`
            ),
          });
        }
      });

      return { count: result.templates.length };
    }),
  delete: protectedProcedure
    .meta({
      openapi: {
        tags: ['Token Template'],
        method: 'POST',
        path: '/token-template/delete',
      },
    })
    .input(tokenTemplateDeleteSchema)
    .mutation(async ({ ctx, input }) => {
      const { auth } = ctx;
      if (getTemplateLock(input.id, auth.user.id))
        throw new TRPCError({
          code: 'CONFLICT',
          message: ctx.i18n.t(
            msg`This template is being edited by another user. Try again in a moment.`
          ),
        });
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

      return result[0];
    }),
  share: protectedProcedure
    .meta({
      openapi: {
        tags: ['Token Template'],
        method: 'POST',
        path: '/token-template/share',
      },
    })
    .input(tokenTemplateShareInputSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      const [template] = await db
        .select({ createdBy: tokenTemplate.createdBy })
        .from(tokenTemplate)
        .where(eq(tokenTemplate.id, input.templateId))
        .limit(1);
      if (!template)
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Token template not found`),
        });
      if (template.createdBy !== auth.user.id)
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(msg`Only template owners can share templates`),
        });

      const targetUserIds = [
        ...new Set(input.userIds.filter((id) => id !== template.createdBy)),
      ];
      if (targetUserIds.length === 0) return { sharedCount: 0 };

      await db
        .insert(tokenTemplateMember)
        .values(
          targetUserIds.map((userId) => ({
            templateId: input.templateId,
            role: input.role,
            userId,
          }))
        )
        .onConflictDoUpdate({
          target: [tokenTemplateMember.templateId, tokenTemplateMember.userId],
          set: { role: input.role },
        });
      // A role change may release an editing lock; subscribers re-check access.
      publishCollectionChange(RefetchChannel.tokenTemplateList);

      return { sharedCount: targetUserIds.length };
    }),
  sharedWith: protectedProcedure
    .meta({
      openapi: {
        tags: ['Token Template'],
        method: 'GET',
        path: '/token-template/shared-with',
      },
    })
    .input(tokenTemplateGetByIdSchema)
    .query(async ({ ctx: { auth, i18n }, input }) => {
      const [template] = await db
        .select({ createdBy: tokenTemplate.createdBy })
        .from(tokenTemplate)
        .where(eq(tokenTemplate.id, input.id))
        .limit(1);
      if (!template)
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Token template not found`),
        });
      if (template.createdBy !== auth.user.id)
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(msg`Only template owners can manage sharing`),
        });

      return db
        .select({
          id: user.id,
          name: user.name,
          username: user.username,
          displayUsername: user.displayUsername,
          showName: user.showName,
          role: tokenTemplateMember.role,
        })
        .from(tokenTemplateMember)
        .innerJoin(user, eq(tokenTemplateMember.userId, user.id))
        .where(
          and(
            eq(tokenTemplateMember.templateId, input.id),
            ne(tokenTemplateMember.userId, template.createdBy)
          )
        )
        .orderBy(asc(user.name));
    }),
  revokeShare: protectedProcedure
    .meta({
      openapi: {
        tags: ['Token Template'],
        method: 'POST',
        path: '/token-template/revoke-share',
      },
    })
    .input(tokenTemplateMemberDeleteSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      const [template] = await db
        .select({ createdBy: tokenTemplate.createdBy })
        .from(tokenTemplate)
        .where(eq(tokenTemplate.id, input.templateId))
        .limit(1);
      if (!template)
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Token template not found`),
        });
      if (template.createdBy !== auth.user.id)
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(msg`Only template owners can manage sharing`),
        });

      const result = await db
        .delete(tokenTemplateMember)
        .where(
          and(
            eq(tokenTemplateMember.templateId, input.templateId),
            eq(tokenTemplateMember.userId, input.userId)
          )
        )
        .returning({ userId: tokenTemplateMember.userId });

      if (result.length === 0)
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`User is not a member of this template`),
        });
      // Losing access may release an editing lock; subscribers re-check access.
      publishCollectionChange(RefetchChannel.tokenTemplateList);

      return result[0];
    }),
});
