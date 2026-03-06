import type { z } from 'zod';

import { tokenInstanceSchema } from '@/db/schemas/token-instance';

export const tokenInstanceRowSchema = tokenInstanceSchema;
export type TokenInstanceRow = z.infer<typeof tokenInstanceRowSchema>;
