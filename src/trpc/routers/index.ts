import { router } from '@/trpc/init';

import { mapRouter } from './map';
import { mapPresenceRouter } from './map-presence';
import { tokenRouter } from './token';
import { tokenTemplateRouter } from './token-template';

export const appRouter = router({
  map: mapRouter,
  presence: mapPresenceRouter,
  token: tokenRouter,
  tokenTemplate: tokenTemplateRouter,
});

export type AppRouter = typeof appRouter;
