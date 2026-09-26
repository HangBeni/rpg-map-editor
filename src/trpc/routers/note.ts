import type { I18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, eq, or, sql } from 'drizzle-orm';
import z from 'zod';

import { db } from '@/db';
import { getMapAccessRole } from '@/db/access';
import { map, note } from '@/db/schema';
import type { MapRole } from '@/db/schemas/enums/validation';
import {
  noteInsertSchema,
  noteListSchema,
  noteSchema,
  noteUpdateSchema,
} from '@/db/schemas/note/validation';
import { publishCollectionChange } from '@/server/collection-sync';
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
  noteId?: string
) {
  const base = and(
    eq(note.mapId, mapId),
    noteId ? eq(note.id, noteId) : undefined
  );
  if (role === 'owner' || role === 'gm') {
    return db.select(noteFields).from(note).where(base);
  }
  if (role === 'player') {
    return db
      .select(noteFields)
      .from(note)
      .where(
        and(
          base,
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
    .select(noteFields)
    .from(note)
    .where(
      and(
        base,
        eq(note.visibility, 'custom'),
        sql`${userId} = ANY(${note.visibilityUserIds})`
      )
    );
}

export const noteRouter = router({
  listForMap: protectedProcedure
    .input(noteListSchema)
    .output(noteSchema.array())
    .query(async ({ ctx: { auth }, input }) => {
      const userId = auth.user.id;
      const accessRole = await getMapAccessRole(input.mapId, userId);
      if (!accessRole) return [];

      return listNotesForMap(input.mapId, userId, accessRole);
    }),
  getForMap: protectedProcedure
    .input(noteListSchema.extend({ id: z.string().min(1) }))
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

      const [created] = await db
        .insert(note)
        .values({
          id: input.id,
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
        .returning();

      if (!created) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: i18n.t(msg`Failed to create note`),
        });
      }
      const item = noteSchema.parse(created);
      publishCollectionChange(RefetchChannel.mapNotes(input.mapId), item.id);
      return item;
    }),
  update: protectedProcedure
    .input(
      z.object({
        id: z.string().min(1),
        data: noteUpdateSchema.omit({ id: true }),
      })
    )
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

      // Keep the denormalized array in sync with the final visibility state:
      // only `custom` notes carry named users; switching away clears them.
      const finalVisibility = input.visibility ?? existingNote.visibility;
      const finalRules = input.visibilityRules ?? existingNote.visibilityRules;
      const visibilityUserIds =
        finalVisibility === 'custom' ? extractUserIds(finalRules) : [];

      if (hasChanges) {
        const [updated] = await db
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
      const [item] = await db
        .select(noteFields)
        .from(note)
        .where(eq(note.id, input.id))
        .limit(1);
      if (!item) throw new TRPCError({ code: 'NOT_FOUND' });
      const parsedItem = noteSchema.parse(item);
      publishCollectionChange(
        RefetchChannel.mapNotes(existingNote.mapId),
        parsedItem.id
      );
      return parsedItem;
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      const { note: existingNote } = await getModifiableNote(
        input.id,
        auth.user.id,
        i18n
      );

      const [deleted] = await db
        .delete(note)
        .where(eq(note.id, input.id))
        .returning();

      if (!deleted) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Note not found`),
        });
      }
      const item = noteSchema.parse(deleted);
      publishCollectionChange(
        RefetchChannel.mapNotes(existingNote.mapId),
        item.id
      );
      return item;
    }),
});
