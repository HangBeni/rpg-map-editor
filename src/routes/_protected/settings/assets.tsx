import { createFileRoute, stripSearchParams } from '@tanstack/react-router';
import { z } from 'zod';

import { AssetInventory } from '@/components/settings/assets/asset-inventory';

const searchSchema = z.object({
  tab: z
    .enum(['tiles', 'tokens', 'background', 'models', 'gmHelpers'])
    .optional()
    .default('tiles'),
});

export const Route = createFileRoute('/_protected/settings/assets')({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ ...searchSchema.parse({}) })] },
  component: AssetInventory,
});
