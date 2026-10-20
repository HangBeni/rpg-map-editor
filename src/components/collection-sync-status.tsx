import { useLingui } from '@lingui/react/macro';

import type { useCollectionSync } from '@/hooks/use-collection-sync';

export function CollectionSyncStatus({
  state,
}: {
  state: ReturnType<typeof useCollectionSync>;
}) {
  const { t } = useLingui();
  if (!state.error && !state.connecting) return null;
  return (
    <div
      role={state.error ? 'alert' : 'status'}
      className='flex items-center gap-3 border-b bg-background px-4 py-2 text-sm'>
      <span>
        {state.error
          ? t`Live updates are disconnected. Displayed data may be outdated.`
          : t`Connecting live updates…`}
      </span>
      {state.error && (
        <button
          type='button'
          className='underline'
          onClick={state.retry}>{t`Reconnect`}</button>
      )}
    </div>
  );
}
