import { router } from '@/trpc/init';

import { mapRouter } from './map';

export const appRouter = router({
  map: mapRouter,
});

export type AppRouter = typeof appRouter;
