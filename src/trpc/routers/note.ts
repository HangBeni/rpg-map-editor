import type { I18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, eq, or, sql } from 'drizzle-orm';

import { db } from '@/db';
import { getMapAccessRole } from '@/db/access';
import { map, note } from '@/db/schema';
import {
  noteDeleteSchema,
  noteInsertSchema,
  noteListSchema,
  noteUpdateSchema,
} from '@/db/schemas/note/validation';
import { getTransactionId } from '@/db/transaction-id';
import { broadcastRefetch } from '@/server/refetch-bus';
import { RefetchChannel } from '@/utils/refetch-channels';

import { protectedProcedure, router } from '../init';

async function assertInsideMap(
  mapId: string,
  input: { posX: number; posY: number },
  i18n: I18n
) {
  const [selectedMap] = await db
    .select({
      width: map.width,
      height: map.height,
    })
    .from(map)
    .where(eq(map.id, mapId))
    .limit(1);

  if (!selectedMap) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: i18n.t(msg`Map not found`),
    });
  }
  if (input.posX >= selectedMap.width || input.posY >= selectedMap.height) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: i18n.t(msg`Note position is outside the map bounds`),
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
  if (!isAuthor && accessRole !== 'owner' && accessRole !== 'gm') {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: i18n.t(
        msg`Only the note author, map owners, and GMs can modify notes`
      ),
    });
  }

  return { note: existingNote, accessRole };
}

export const noteRouter = router({
  list: protectedProcedure
    .input(noteListSchema)
    .query(async ({ ctx: { auth }, input }) => {
      const userId = auth.user.id;
      const accessRole = await getMapAccessRole(input.mapId, userId);
      if (!accessRole) return [];

      const selectFields = {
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

      const baseCondition = eq(note.mapId, input.mapId);

      if (accessRole === 'owner' || accessRole === 'gm') {
        return db.select(selectFields).from(note).where(baseCondition);
      }

      if (accessRole === 'player') {
        return db
          .select(selectFields)
          .from(note)
          .where(
            and(
              baseCondition,
              or(
                eq(note.visibility, 'players'),
                eq(note.ownerId, userId),
                and(
                  eq(note.visibility, 'custom'),
                  sql`${userId} = ANY(${note.visibilityUserIds})`
                )
              )
            )
          );
      }

      return db
        .select(selectFields)
        .from(note)
        .where(
          and(
            baseCondition,
            eq(note.visibility, 'custom'),
            sql`${userId} = ANY(${note.visibilityUserIds})`
          )
        );
    }),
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

      await assertInsideMap(input.mapId, input, i18n);

      const result = await db.transaction(async (transaction) => {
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
      broadcastRefetch(RefetchChannel.mapNotes(input.mapId));
      return result;
    }),
  update: protectedProcedure
    .input(noteUpdateSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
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

      // Keep the denormalized array in sync with the final visibility state:
      // only `custom` notes carry named users; switching away clears them.
      const finalVisibility = input.visibility ?? existingNote.visibility;
      const finalRules = input.visibilityRules ?? existingNote.visibilityRules;
      const visibilityUserIds =
        finalVisibility === 'custom' ? extractUserIds(finalRules) : [];

      const result = await db.transaction(async (transaction) => {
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
      broadcastRefetch(RefetchChannel.mapNotes(existingNote.mapId));
      return result;
    }),
  delete: protectedProcedure
    .input(noteDeleteSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      const { note: existingNote } = await getModifiableNote(
        input.id,
        auth.user.id,
        i18n
      );

      const result = await db.transaction(async (transaction) => {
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
      broadcastRefetch(RefetchChannel.mapNotes(existingNote.mapId));
      return result;
    }),
});
