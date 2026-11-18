import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { hash } from 'argon2';
import { and, asc, eq, ilike, inArray, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';

import { db } from '@/db';
import { account, session, tokenInstance, user } from '@/db/schema';
import {
  updateNameSchema,
  updateUsernameSchema,
  userGetByIdsInputSchema,
  userSearchInputSchema,
} from '@/db/schemas/auth/validation';
import { getPresignedUrl, getS3Key } from '@/storage/minio';

import { procedure, protectedProcedure, router } from '../init';

export const userRouter = router({
  me: protectedProcedure
    .meta({ openapi: { tags: ['User'], method: 'GET', path: '/user/me' } })
    .query(async ({ ctx }) => {
      // Read the user row, not the session: the session cookie cache can lag
      // up to its TTL behind profile changes (e.g. a fresh avatar upload).
      const [row] = await db
        .select({
          id: user.id,
          name: user.name,
          email: user.email,
          username: user.username,
          displayUsername: user.displayUsername,
          showName: user.showName,
          image: user.image,
        })
        .from(user)
        .where(eq(user.id, ctx.auth.user.id));
      if (!row) return null;
      const key = getS3Key(row.image ?? '');
      return {
        id: row.id,
        name: row.name,
        email: row.email,
        username: row.username,
        displayUsername: row.displayUsername,
        showName: row.showName,
        image: key ? await getPresignedUrl(key) : null,
      };
    }),
  signOutGuest: protectedProcedure
    .meta({
      openapi: { tags: ['User'], method: 'POST', path: '/user/sign-out-guest' },
    })
    .mutation(async ({ ctx }) => {
      const guestId = ctx.auth.user.id;
      if (!ctx.auth.user.isAnonymous) {
        throw new TRPCError({ code: 'FORBIDDEN' });
      }
      const mapOwner = sql`(
      SELECT m.owner_id FROM map m WHERE m.id = ${tokenInstance.mapId}
    )`;
      await db.transaction(async (tx) => {
        await tx
          .update(tokenInstance)
          .set({ ownerId: mapOwner })
          .where(eq(tokenInstance.ownerId, guestId));
        await tx
          .update(tokenInstance)
          .set({ modifiedBy: mapOwner })
          .where(eq(tokenInstance.modifiedBy, guestId));
        await tx.delete(user).where(eq(user.id, guestId));
      });
      return { ok: true };
    }),
  updateUsername: protectedProcedure
    .meta({
      openapi: {
        tags: ['User'],
        method: 'POST',
        path: '/user/update-username',
      },
    })
    .input(updateUsernameSchema)
    .mutation(async ({ ctx, input }) => {
      const username = input.username.toLowerCase();
      const [taken] = await db
        .select({ id: user.id })
        .from(user)
        .where(sql`lower(${user.username}) = ${username}`);
      if (taken && taken.id !== ctx.auth.user.id) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: ctx.i18n.t(msg`That username is already taken`),
        });
      }
      // The unique column stores the lowercase handle; the entered casing is
      // kept in displayUsername for frontend display.
      await db
        .update(user)
        .set({ username, displayUsername: input.username })
        .where(eq(user.id, ctx.auth.user.id));
      return { username, displayUsername: input.username };
    }),
  usernameAvailability: protectedProcedure
    .meta({
      openapi: {
        tags: ['User'],
        method: 'GET',
        path: '/user/username-availability',
      },
    })
    .input(updateUsernameSchema)
    .query(async ({ ctx, input }) => {
      const [taken] = await db
        .select({ id: user.id })
        .from(user)
        .where(sql`lower(${user.username}) = ${input.username.toLowerCase()}`);
      return { available: !taken || taken.id === ctx.auth.user.id };
    }),
  updateShowName: protectedProcedure
    .meta({
      openapi: {
        tags: ['User'],
        method: 'POST',
        path: '/user/update-show-name',
      },
    })
    .input(z.boolean())
    .mutation(async ({ ctx, input }) => {
      await db
        .update(user)
        .set({ showName: input })
        .where(eq(user.id, ctx.auth.user.id));
      return { showName: input };
    }),
  updateName: protectedProcedure
    .meta({
      openapi: { tags: ['User'], method: 'POST', path: '/user/update-name' },
    })
    .input(updateNameSchema)
    .mutation(async ({ ctx, input }) => {
      // The display name is not unique, so no availability check is needed.
      await db
        .update(user)
        .set({ name: input.name })
        .where(eq(user.id, ctx.auth.user.id));
      return { name: input.name };
    }),
  search: protectedProcedure
    .meta({ openapi: { tags: ['User'], method: 'GET', path: '/user/search' } })
    .input(userSearchInputSchema)
    .query(async ({ ctx: { auth }, input }) => {
      const trimmedSearch = input.search.trim();
      const searchPattern = `%${trimmedSearch}%`;

      return db
        .select({
          id: user.id,
          name: user.name,
          username: user.username,
          displayUsername: user.displayUsername,
          showName: user.showName,
        })
        .from(user)
        .where(
          and(
            ne(user.id, auth.user.id),
            trimmedSearch
              ? or(
                  ilike(user.name, searchPattern),
                  ilike(user.email, searchPattern)
                )
              : undefined
          )
        )
        .orderBy(asc(user.name))
        .limit(input.limit);
    }),
  getByIds: protectedProcedure
    .meta({
      openapi: { tags: ['User'], method: 'GET', path: '/user/get-by-ids' },
    })
    .input(userGetByIdsInputSchema)
    .query(async ({ input }) => {
      const rows = await db
        .select({
          id: user.id,
          name: user.name,
          username: user.username,
          displayUsername: user.displayUsername,
          showName: user.showName,
          image: user.image,
        })
        .from(user)
        .where(inArray(user.id, input.ids));
      return Promise.all(
        rows.map(async (row) => {
          const key = getS3Key(row.image ?? '');
          return { ...row, image: key ? await getPresignedUrl(key) : null };
        })
      );
    }),
  // No verification email by design: anyone who knows a user's name,
  // username, or email can reset their password.
  resetPassword: procedure
    .meta({
      openapi: { tags: ['User'], method: 'POST', path: '/user/reset-password' },
    })
    .input(
      z.object({
        identifier: z.string().trim().min(1),
        password: z.string().min(8),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const q = input.identifier.toLowerCase();
      const [found] = await db
        .select({ id: user.id })
        .from(user)
        .where(
          or(
            sql`lower(${user.email}) = ${q}`,
            sql`lower(${user.username}) = ${q}`,
            sql`lower(${user.name}) = ${q}`
          )
        )
        .limit(1);
      if (!found)
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: ctx.i18n.t(
            msg`No user found with that name, username, or email`
          ),
        });
      await db.transaction(async (tx) => {
        await tx
          .update(account)
          .set({ password: await hash(input.password) })
          .where(
            and(
              eq(account.userId, found.id),
              eq(account.providerId, 'credential')
            )
          );
        await tx.delete(session).where(eq(session.userId, found.id));
      });
      return { ok: true };
    }),
});
