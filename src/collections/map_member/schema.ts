import type { z } from 'zod';

import { mapMemberSchema } from '@/db/schemas/map-member';

export const mapMemberRowSchema = mapMemberSchema;
export type MapMemberRow = z.infer<typeof mapMemberRowSchema>;
