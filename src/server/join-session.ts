import { createServerFn } from '@tanstack/react-start';
import { getRequest, setResponseHeader } from '@tanstack/react-start/server';
import { serialize } from 'cookie-es';

import { auth } from '@/auth';
import { sessionInputSchema } from '@/db/schemas/game-session/validation';
import { joinSession } from '@/db/session-access';

export const joinGameSession = createServerFn({ method: 'POST' })
  .validator(sessionInputSchema)
  .handler(async ({ data }) => {
    const request = getRequest();
    const authSession = await auth.api.getSession({ headers: request.headers });
    if (!authSession || authSession.session.expiresAt <= new Date())
      throw new Error('You must be signed in');

    // The shared transaction checks membership and expiry before refreshing activity.
    const session = await joinSession(data.sessionId, authSession.user.id);
    setResponseHeader(
      'Set-Cookie',
      serialize('rpg_active_session', session.sessionId, {
        httpOnly: true,
        sameSite: 'lax',
        secure: new URL(request.url).protocol === 'https:',
        path: '/',
        maxAge: 7 * 24 * 60 * 60,
      })
    );
    return session;
  });
