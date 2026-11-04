import { createFileRoute } from '@tanstack/react-router';

import { AssetInventory } from '@/components/settings/assets/asset-inventory';

export const Route = createFileRoute('/_protected/settings/assets')({
  component: AssetInventory,
});
