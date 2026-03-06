import type { z } from 'zod';

import { assetSchema } from '@/db/schemas/asset';

export const assetRowSchema = assetSchema;
export type AssetRow = z.infer<typeof assetRowSchema>;
