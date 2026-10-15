import { router } from '@/trpc/init';

import { assetRouter } from './asset';
import { billOfMaterialsRouter } from './bill-of-materials';
import { gameSessionRouter } from './game-session';
import { gmHelperNoteRouter } from './gm-helper-note';
import { gmSessionCueRouter } from './gm-session-cue';
import { mapRouter } from './map';
import { noteRouter } from './note';
import { presenceRouter } from './presence';
import { sessionScreenRouter } from './session-screen';
import { syncRouter } from './sync';
import { tileDefinitionRouter } from './tile-definition';
import { tokenRouter } from './token';
import { tokenTemplateRouter } from './token-template';
import { userRouter } from './user';

export const appRouter = router({
  billOfMaterials: billOfMaterialsRouter,
  sessionScreen: sessionScreenRouter,
  asset: assetRouter,
  gameSession: gameSessionRouter,
  gmHelperNote: gmHelperNoteRouter,
  gmSessionCue: gmSessionCueRouter,
  map: mapRouter,
  note: noteRouter,
  presence: presenceRouter,
  sync: syncRouter,
  token: tokenRouter,
  tileDefinition: tileDefinitionRouter,
  tokenTemplate: tokenTemplateRouter,
  user: userRouter,
});

export type AppRouter = typeof appRouter;
