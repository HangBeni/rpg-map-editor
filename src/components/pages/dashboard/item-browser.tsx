import { Trans } from '@lingui/react/macro';
import { useSearch } from '@tanstack/react-router';
import { Grid2X2 } from 'lucide-react';

import MapGrid from './tables/map/grid';
import TokenGrid from './tables/token/grid';

export default function ItemBrowser() {
  const { types } = useSearch({ from: '/_protected/dashboard' });
  const showMaps = types.includes('maps');
  const showTokens = types.includes('tokens');

  if (!showMaps && !showTokens) {
    return (
      <section className='flex min-h-72 flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-8 text-center'>
        <Grid2X2 className='size-5 text-muted-foreground' />
        <p className='font-semibold text-sm'>
          <Trans>No dashboard sections selected</Trans>
        </p>
        <p className='text-muted-foreground text-sm'>
          <Trans>Select Maps or Tokens to show dashboard content.</Trans>
        </p>
      </section>
    );
  }

  return (
    <div className='grid gap-8'>
      {showMaps && <MapGrid />}
      {showTokens && <TokenGrid />}
    </div>
  );
}
