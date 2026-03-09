import { router } from '@/trpc/init';
import { assetRouter } from '@/trpc/routers/asset';
import { mapRouter } from '@/trpc/routers/map';
import { mapChunkRouter } from '@/trpc/routers/map-chunk';
import { mapEventLogRouter } from '@/trpc/routers/map-event-log';
import { mapFogChunkRouter } from '@/trpc/routers/map-fog-chunk';
import { mapMemberRouter } from '@/trpc/routers/map-member';
import { noteRouter } from '@/trpc/routers/note';
import { tokenInstanceRouter } from '@/trpc/routers/token-instance';
import { tokenTemplateRouter } from '@/trpc/routers/token-template';
import { userRouter } from '@/trpc/routers/user';

export const appRouter = router({
  user: userRouter,
  map: mapRouter,
  mapMember: mapMemberRouter,
  mapChunk: mapChunkRouter,
  mapFogChunk: mapFogChunkRouter,
  asset: assetRouter,
  tokenTemplate: tokenTemplateRouter,
  tokenInstance: tokenInstanceRouter,
  note: noteRouter,
  mapEventLog: mapEventLogRouter,
});

export type AppRouter = typeof appRouter;
