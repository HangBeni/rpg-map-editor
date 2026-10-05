import { mergeRouters } from '../init';
import { mapReadRouter } from './map-read';
import { mapWriteRouter } from './map-write';

export const mapRouter = mergeRouters(mapReadRouter, mapWriteRouter);
