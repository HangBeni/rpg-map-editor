import { useLingui } from '@lingui/react/macro';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useRouteContext } from '@tanstack/react-router';
import { useEffect } from 'react';

import SignOutButton from '@/components/sign-out-button';
import { Button } from '@/components/ui/button';
import { Loader } from '@/components/ui/loader';
import { clearActiveSession } from '@/server/active-session';

export function SessionUnavailable({
  sessionId,
  errorMessage,
  onRetry,
}: {
  sessionId: string;
  errorMessage?: string;
  onRetry: () => void | Promise<void>;
}) {
  const { t, i18n } = useLingui();
  const { auth, trpc, queryClient } = useRouteContext({ from: '/_protected' });
  const statusQuery = useQuery(
    trpc.gameSession.status.queryOptions(
      {
        sessionId,
      },
      { placeholderData: undefined }
    )
  );
  const { mutate: clear } = useMutation({
    mutationFn: () => clearActiveSession({ data: { sessionId } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['active-session'] });
    },
  });
  const status =
    statusQuery.isFetching || statusQuery.isError
      ? undefined
      : statusQuery.data;
  useEffect(() => {
    if (status && status.status !== 'active') clear();
  }, [status, clear]);

  if (statusQuery.isPending || statusQuery.isFetching) return <Loader />;
  const unavailable = !!status && status.status !== 'active';
  return (
    <div role='alert' className='mx-auto grid max-w-lg gap-4 p-6'>
      <h1 className='text-xl font-semibold'>
        {status?.status === 'expired'
          ? t`Session expired`
          : unavailable
            ? t`Session unavailable`
            : t`Could not open session`}
      </h1>
      <p className='text-muted-foreground'>
        {status?.status === 'expired'
          ? t`This session expired on ${status.expiresAt.toLocaleString(i18n.locale)}. Its play maps are no longer accessible.`
          : unavailable
            ? t`This session has expired or is no longer available to you.`
            : (errorMessage ?? t`Could not open session`)}
      </p>
      <div className='flex flex-wrap gap-2'>
        {auth?.user.isAnonymous ? (
          <SignOutButton />
        ) : (
          <Button asChild>
            <Link to='/dashboard'>{t`Back to dashboard`}</Link>
          </Button>
        )}
        {!unavailable && (
          <Button
            variant='outline'
            onClick={async () => {
              await Promise.all([statusQuery.refetch(), onRetry()]);
            }}>{t`Retry`}</Button>
        )}
      </div>
    </div>
  );
}
