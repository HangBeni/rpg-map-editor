import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';

import { db } from '@/db';
import { getMapAccessRole } from '@/db/access';
import { map, note } from '@/db/schema';
import {
  noteDeleteSchema,
  noteInsertSchema,
  noteUpdateSchema,
} from '@/db/schemas/note/validation';
import { getTransactionId } from '@/db/transaction-id';

import { protectedProcedure, router } from '../init';

async function getMapBounds(mapId: string) {
  const [selectedMap] = await db
    .select({
      width: map.width,
      height: map.height,
    })
    .from(map)
    .where(eq(map.id, mapId))
    .limit(1);

  return selectedMap ?? null;
}

function assertInsideMap(
  input: { posX: number; posY: number },
  bounds: { width: number; height: number },
  message: string
) {
  if (input.posX >= bounds.width || input.posY >= bounds.height) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message,
    });
  }
}

function extractUserIds(rules: { userIds?: unknown }): string[] {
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

export const noteRouter = router({
  insert: protectedProcedure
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

      const bounds = await getMapBounds(input.mapId);
      if (!bounds) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Map not found`),
        });
      }
      assertInsideMap(
        input,
        bounds,
        i18n.t(msg`Note position is outside the map bounds`)
      );

      return db.transaction(async (transaction) => {
        const [created] = await transaction
          .insert(note)
          .values({
            mapId: input.mapId,
            ownerId: auth.user.id,
            visibility: input.visibility,
            visibilityRules: input.visibilityRules,
            visibilityUserIds:
              input.visibility === 'custom'
                ? extractUserIds(input.visibilityRules)
                : [],
            content: input.content,
            posX: input.posX,
            posY: input.posY,
          })
          .returning({ id: note.id });

        if (!created) {
          throw new TRPCError({
            code: 'INTERNAL_SERVER_ERROR',
            message: i18n.t(msg`Failed to create note`),
          });
        }

        return { txid: await getTransactionId(transaction) };
      });
    }),
  update: protectedProcedure
    .input(noteUpdateSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      const existingNote = await getExistingNote(input.id);
      if (!existingNote) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Note not found`),
        });
      }

      const accessRole = await getMapAccessRole(
        existingNote.mapId,
        auth.user.id
      );
      const isAuthor = existingNote.ownerId === auth.user.id;
      if (!isAuthor && accessRole !== 'owner' && accessRole !== 'gm') {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(
            msg`Only the note author, map owners, and GMs can edit notes`
          ),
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

      const hasChanges =
        input.visibility !== undefined ||
        input.visibilityRules !== undefined ||
        input.content !== undefined;

      // Keep the denormalized array in sync with the final visibility state:
      // only `custom` notes carry named users; switching away clears them.
      const finalVisibility = input.visibility ?? existingNote.visibility;
      const finalRules = input.visibilityRules ?? existingNote.visibilityRules;
      const visibilityUserIds =
        finalVisibility === 'custom' ? extractUserIds(finalRules) : [];

      return db.transaction(async (transaction) => {
        if (hasChanges) {
          const [updated] = await transaction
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
            .returning({ id: note.id });

          if (!updated) {
            throw new TRPCError({
              code: 'NOT_FOUND',
              message: i18n.t(msg`Note not found`),
            });
          }
        }

        return { txid: await getTransactionId(transaction) };
      });
    }),
  delete: protectedProcedure
    .input(noteDeleteSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      const existingNote = await getExistingNote(input.id);
      if (!existingNote) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Note not found`),
        });
      }

      const accessRole = await getMapAccessRole(
        existingNote.mapId,
        auth.user.id
      );
      const isAuthor = existingNote.ownerId === auth.user.id;
      if (!isAuthor && accessRole !== 'owner' && accessRole !== 'gm') {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(
            msg`Only the note author, map owners, and GMs can delete notes`
          ),
        });
      }

      return db.transaction(async (transaction) => {
        const [deleted] = await transaction
          .delete(note)
          .where(eq(note.id, input.id))
          .returning({ id: note.id });

        if (!deleted) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: i18n.t(msg`Note not found`),
          });
        }

        return { txid: await getTransactionId(transaction) };
      });
    }),
});
