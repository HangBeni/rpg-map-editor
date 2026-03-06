import type { z } from 'zod';

import { mapChunkSchema } from '@/db/schemas/map-chunk';

export const mapChunkRowSchema = mapChunkSchema;
export type MapChunkRow = z.infer<typeof mapChunkRowSchema>;
