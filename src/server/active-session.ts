import { createServerFn } from '@tanstack/react-start';
import {
  deleteCookie,
  getCookie,
  getRequest,
} from '@tanstack/react-start/server';

import { auth } from '@/auth';
import { resolveSessionAccess } from '@/db/access';
import { sessionInputSchema } from '@/db/schemas/game-session/validation';

export const ACTIVE_SESSION_COOKIE = 'rpg_active_session';

export const getActiveSession = createServerFn({ method: 'GET' }).handler(
  async () => {
    const authSession = await auth.api.getSession({
      headers: getRequest().headers,
    });
    if (!authSession || authSession.session.expiresAt <= new Date())
      return null;
    const sessionId = getCookie(ACTIVE_SESSION_COOKIE);
    if (!sessionId) return null;
    const access = await resolveSessionAccess(authSession.user.id, {
      kind: 'play',
      sessionId,
    });
    if (access?.allowed) return sessionId;
    deleteCookie(ACTIVE_SESSION_COOKIE, { path: '/' });
    return null;
  }
);

export const clearActiveSession = createServerFn({ method: 'POST' })
  .validator(sessionInputSchema)
  .handler(async ({ data }) => {
    const authSession = await auth.api.getSession({
      headers: getRequest().headers,
    });
    if (!authSession || authSession.session.expiresAt <= new Date())
      throw new Error('You must be signed in');
    // Leaving an older tab must not clear a different remembered session.
    if (getCookie(ACTIVE_SESSION_COOKIE) === data.sessionId)
      deleteCookie(ACTIVE_SESSION_COOKIE, { path: '/' });
  });
