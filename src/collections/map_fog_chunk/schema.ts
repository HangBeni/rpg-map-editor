import type { z } from 'zod';

import { mapFogChunkSchema } from '@/db/schemas/map-fog-chunk';

export const mapFogChunkRowSchema = mapFogChunkSchema;
export type MapFogChunkRow = z.infer<typeof mapFogChunkRowSchema>;
