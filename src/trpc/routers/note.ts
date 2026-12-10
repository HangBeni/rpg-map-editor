import type { I18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, eq, inArray, or, sql } from 'drizzle-orm';

import { db } from '@/db';
import { getMapAccessRole } from '@/db/access';
import { assertPlayMapPosition, withMapBounds } from '@/db/map-bounds';
import { retrySerializationFailure } from '@/db/retry';
import { note } from '@/db/schema';
import type { MapRole, NoteVisibility } from '@/db/schemas/enums/validation';
import {
  noteDeleteSchema,
  noteGetForMapSchema,
  noteInsertSchema,
  noteListSchema,
  noteSchema,
  noteUpdateInputSchema,
} from '@/db/schemas/note/validation';
import { withMapSessionActivity } from '@/db/session-activity';
import { noteVisibilityByRole } from '@/utils/note-visibility';

import { protectedProcedure, router } from '../init';

function getVisibilityUserIds(
  visibility: NoteVisibility,
  rules: { userIds?: unknown }
): string[] {
  if (visibility !== 'custom') return [];
  const raw = rules.userIds;
  if (!Array.isArray(raw)) return [];
  return raw.filter((value): value is string => typeof value === 'string');
}

async function getExistingNote(noteId: string) {
  const [existingNote] = await db
    .select({
      id: note.id,
      mapId: note.mapId,
      ownerId: note.ownerId,
      visibility: note.visibility,
      visibilityRules: note.visibilityRules,
    })
    .from(note)
    .where(eq(note.id, noteId))
    .limit(1);

  return existingNote ?? null;
}

async function getModifiableNote(noteId: string, userId: string, i18n: I18n) {
  const existingNote = await getExistingNote(noteId);
  if (!existingNote) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: i18n.t(msg`Note not found`),
    });
  }

  const accessRole = await getMapAccessRole(existingNote.mapId, userId);
  const isAuthor = existingNote.ownerId === userId;
  if (
    !accessRole ||
    (!isAuthor && accessRole !== 'owner' && accessRole !== 'gm')
  ) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: i18n.t(
        msg`Only the note author, map owners, and GMs can modify notes`
      ),
    });
  }

  return { note: existingNote, accessRole };
}

const noteFields = {
  id: note.id,
  mapId: note.mapId,
  ownerId: note.ownerId,
  visibility: note.visibility,
  visibilityRules: note.visibilityRules,
  content: note.content,
  posX: note.posX,
  posY: note.posY,
  createdAt: note.createdAt,
  updatedAt: note.updatedAt,
};

function listNotesForMap(
  mapId: string,
  userId: string,
  role: MapRole,
  id?: string | string[]
) {
  const base = and(
    eq(note.mapId, mapId),
    id ? inArray(note.id, Array.isArray(id) ? id : [id]) : undefined
  );
  const policy = noteVisibilityByRole[role];
  return db
    .select(noteFields)
    .from(note)
    .where(
      and(
        base,
        policy.all
          ? undefined
          : or(
              policy.players ? eq(note.visibility, 'players') : undefined,
              policy.own ? eq(note.ownerId, userId) : undefined,
              and(
                eq(note.visibility, 'custom'),
                sql`${userId} = ANY(${note.visibilityUserIds})`
              )
            )
      )
    );
}

export const noteRouter = router({
  listForMap: protectedProcedure
    .meta({
      openapi: { tags: ['Note'], method: 'GET', path: '/note/list-for-map' },
    })
    .input(noteListSchema)
    .output(noteSchema.array())
    .query(async ({ ctx: { auth }, input }) => {
      const userId = auth.user.id;
      const accessRole = await getMapAccessRole(input.mapId, userId);
      if (!accessRole) return [];

      return listNotesForMap(input.mapId, userId, accessRole, input.ids);
    }),
  getForMap: protectedProcedure
    .meta({
      openapi: { tags: ['Note'], method: 'GET', path: '/note/get-for-map' },
    })
    .input(noteGetForMapSchema)
    .output(noteSchema.nullable())
    .query(async ({ ctx: { auth }, input }) => {
      const accessRole = await getMapAccessRole(input.mapId, auth.user.id);
      if (!accessRole) return null;
      const [item] = await listNotesForMap(
        input.mapId,
        auth.user.id,
        accessRole,
        input.id
      ).limit(1);
      return item ?? null;
    }),
  create: protectedProcedure
    .meta({ openapi: { tags: ['Note'], method: 'POST', path: '/note/create' } })
    .input(noteInsertSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      const accessRole = await getMapAccessRole(input.mapId, auth.user.id);
      if (!accessRole || accessRole === 'viewer') {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(msg`Only map owners, GMs, and players can add notes`),
        });
      }
      if (input.visibility === 'gm_only' && accessRole === 'player') {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(
            msg`Only map owners and GMs can create GM-only notes`
          ),
        });
      }

      const created = await retrySerializationFailure(() =>
        withMapBounds(input.mapId, async (tx, current) => {
          assertPlayMapPosition(current, input.posX, input.posY);
          const [created] = await tx
            .insert(note)
            .values({
              id: input.id,
              mapId: input.mapId,
              ownerId: auth.user.id,
              visibility: input.visibility,
              visibilityRules: input.visibilityRules,
              visibilityUserIds: getVisibilityUserIds(
                input.visibility,
                input.visibilityRules
              ),
              content: input.content,
              posX: input.posX,
              posY: input.posY,
            })
            .returning();

          if (!created) {
            throw new TRPCError({
              code: 'INTERNAL_SERVER_ERROR',
              message: i18n.t(msg`Failed to create note`),
            });
          }
          return created;
        })
      );
      const item = noteSchema.parse(created);
      return item;
    }),
  update: protectedProcedure
    .meta({ openapi: { tags: ['Note'], method: 'POST', path: '/note/update' } })
    .input(noteUpdateInputSchema)
    .mutation(async ({ ctx: { auth, i18n }, input: request }) => {
      const input = { id: request.id, ...request.data };
      const { note: existingNote, accessRole } = await getModifiableNote(
        input.id,
        auth.user.id,
        i18n
      );
      if (input.visibility === 'gm_only' && accessRole === 'player') {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(
            msg`Only map owners and GMs can create GM-only notes`
          ),
        });
      }

      const hasChanges =
        input.visibility !== undefined ||
        input.visibilityRules !== undefined ||
        input.content !== undefined;

      const finalVisibility = input.visibility ?? existingNote.visibility;
      const finalRules = input.visibilityRules ?? existingNote.visibilityRules;
      const visibilityUserIds = getVisibilityUserIds(
        finalVisibility,
        finalRules
      );

      if (hasChanges) {
        const [updated] = await withMapSessionActivity(
          existingNote.mapId,
          (tx) =>
            tx
              .update(note)
              .set({
                ...(input.visibility !== undefined && {
                  visibility: input.visibility,
                }),
                ...(input.visibilityRules !== undefined && {
                  visibilityRules: input.visibilityRules,
                }),
                ...(input.content !== undefined && {
                  content: input.content,
                }),
                visibilityUserIds,
              })
              .where(eq(note.id, input.id))
              .returning({ id: note.id })
        );

        if (!updated) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: i18n.t(msg`Note not found`),
          });
        }
      }
      const [item] = await db
        .select(noteFields)
        .from(note)
        .where(eq(note.id, input.id))
        .limit(1);
      if (!item) throw new TRPCError({ code: 'NOT_FOUND' });
      const parsedItem = noteSchema.parse(item);
      return parsedItem;
    }),
  delete: protectedProcedure
    .meta({ openapi: { tags: ['Note'], method: 'POST', path: '/note/delete' } })
    .input(noteDeleteSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      const { note: existingNote } = await getModifiableNote(
        input.id,
        auth.user.id,
        i18n
      );

      const deleted = await retrySerializationFailure(() =>
        withMapBounds(existingNote.mapId, async (tx) => {
          const [deleted] = await tx
            .delete(note)
            .where(eq(note.id, input.id))
            .returning();

          if (!deleted) {
            throw new TRPCError({
              code: 'NOT_FOUND',
              message: i18n.t(msg`Note not found`),
            });
          }
          return deleted;
        })
      );
      const item = noteSchema.parse(deleted);
      return item;
    }),
});
