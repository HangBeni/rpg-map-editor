import { router } from '@/trpc/init';

import { assetRouter } from './asset';
import { mapRouter } from './map';
import { noteRouter } from './note';
import { presenceRouter } from './presence';
import { syncRouter } from './sync';
import { tokenRouter } from './token';
import { tokenTemplateRouter } from './token-template';
import { userRouter } from './user';

export const appRouter = router({
  asset: assetRouter,
  map: mapRouter,
  note: noteRouter,
  presence: presenceRouter,
  sync: syncRouter,
  token: tokenRouter,
  tokenTemplate: tokenTemplateRouter,
  user: userRouter,
});

export type AppRouter = typeof appRouter;
