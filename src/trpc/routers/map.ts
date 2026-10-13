import { mergeRouters } from '../init';
import { mapFogRouter } from './map-fog';
import { mapReadRouter } from './map-read';
import { mapWriteRouter } from './map-write';

export const mapRouter = mergeRouters(
  mapReadRouter,
  mapWriteRouter,
  mapFogRouter
);
