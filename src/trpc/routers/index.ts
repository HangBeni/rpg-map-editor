import { router } from '@/trpc/init';

import { mapRouter } from './map';
import { tokenTemplateRouter } from './token-template';

export const appRouter = router({
  map: mapRouter,
  tokenTemplate: tokenTemplateRouter,
});

export type AppRouter = typeof appRouter;
