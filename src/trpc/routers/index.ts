import { router } from '@/trpc/init';

import { mapRouter } from './map';
import { tokenRouter } from './token';
import { tokenTemplateRouter } from './token-template';

export const appRouter = router({
  map: mapRouter,
  token: tokenRouter,
  tokenTemplate: tokenTemplateRouter,
});

export type AppRouter = typeof appRouter;
