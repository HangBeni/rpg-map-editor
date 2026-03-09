import { z } from 'zod';

import { mapSchema } from '@/db/schemas/map';

export const mapRowSchema = mapSchema.extend({
  ownerName: z.string().min(1).optional(),
  currentUserRole: z.enum(['owner', 'gm', 'player', 'viewer']).optional(),
  accessType: z.enum(['owned', 'shared']).optional(),
});
export type MapRow = z.infer<typeof mapRowSchema>;
