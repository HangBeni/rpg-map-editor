import { createServerFn } from '@tanstack/react-start';
import { getRequest, setResponseHeader } from '@tanstack/react-start/server';
import { serialize } from 'cookie-es';

import { auth } from '@/auth';
import { db } from '@/db';
import { sessionInputSchema } from '@/db/schemas/game-session/validation';
import { lockSession } from '@/db/session-access';

import { ACTIVE_SESSION_COOKIE } from './active-session';

/**
 * HTTP entry point: verifies the auth session, joins the game session
 * (lockSession in its own transaction), and sets the active-session cookie.
 * Returns the join summary.
 */
export const joinGameSession = createServerFn({ method: 'POST' })
  .validator(sessionInputSchema)
  .handler(async ({ data }) => {
    const request = getRequest();
    const authSession = await auth.api.getSession({ headers: request.headers });
    if (!authSession || authSession.session.expiresAt <= new Date())
      throw new Error('You must be signed in');

    // The shared transaction checks membership and expiry before refreshing activity.
    const { session } = await db.transaction((tx) =>
      lockSession(tx, data.sessionId, authSession.user.id)
    );
    setResponseHeader(
      'Set-Cookie',
      serialize(ACTIVE_SESSION_COOKIE, session.id, {
        httpOnly: true,
        sameSite: 'lax',
        secure: new URL(request.url).protocol === 'https:',
        path: '/',
        maxAge: 7 * 24 * 60 * 60,
      })
    );
    return {
      sessionId: session.id,
      mapId: session.currentMapId,
      expiresAt: session.expiresAt,
    };
  });
