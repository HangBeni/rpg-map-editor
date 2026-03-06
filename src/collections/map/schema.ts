import type { z } from 'zod';

import { mapSchema } from '@/db/schemas/map';

export const mapRowSchema = mapSchema;
export type MapRow = z.infer<typeof mapRowSchema>;
