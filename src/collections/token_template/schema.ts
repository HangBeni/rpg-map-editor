import type { z } from 'zod';

import { tokenTemplateSchema } from '@/db/schemas/token-template';

export const tokenTemplateRowSchema = tokenTemplateSchema;
export type TokenTemplateRow = z.infer<typeof tokenTemplateRowSchema>;
