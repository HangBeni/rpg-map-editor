import { useLingui } from '@lingui/react/macro';
import { useSelector } from '@tanstack/react-form';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useRouteContext } from '@tanstack/react-router';
import { useState } from 'react';
import { toast } from 'sonner';
import z from 'zod';

import { authClient } from '@/auth-client';
import SignOutButton from '@/components/sign-out-button';
import { SubmitButton } from '@/components/submit-button';
import { Button } from '@/components/ui/button';
import { Loader } from '@/components/ui/loader';
import { joinGameSession } from '@/server/join-session';
import { useAppForm } from '@/utils/form';

import { SessionEntry } from './session-entry';

export function GuestOnboarding({
  sessionId,
  hasGuestSession,
}: {
  sessionId: string;
  hasGuestSession: boolean;
}) {
  const { t } = useLingui();
  const { trpc } = useRouteContext({ from: '/_protected' });
  const [signedIn, setSignedIn] = useState(hasGuestSession);

  const availability = useQuery(
    trpc.gameSession.guestAvailability.queryOptions(
      { sessionId },
      { staleTime: 0 }
    )
  );
  const { mutateAsync: join } = useMutation(
    trpc.gameSession.joinAsGuest.mutationOptions({
      onSuccess: () => {
        toast.success(t`Joined session successfully!`);
        availability.refetch();
      },
    })
  );

  const form = useAppForm({
    defaultValues: { name: '' },
    validators: {
      onSubmit: z.object({
        name: z.string().trim().min(1).max(30),
      }),
    },
    onSubmit: async ({ value: { name } }) => {
      try {
        if (!signedIn) {
          const result = await authClient.signIn.anonymous();
          if (result.error) throw new Error(result.error.message);
          setSignedIn(true);
        }
        await join({ sessionId, name });
        await joinGameSession({ data: { sessionId } });
        window.location.assign(`/session/${encodeURIComponent(sessionId)}`);
      } catch (error) {
        if (Error.isError(error)) {
          toast.error(t`Could not join session. Please try again.`, {
            description: error.message,
          });
        }
      }
    },
  });
  const name = useSelector(form.store, (state) => state.values.name);

  if (availability.isPending) return <Loader />;
  if (availability.isError || !availability.data)
    return (
      <SessionEntry title={t`Session unavailable`} alert>
        <p className='text-muted-foreground'>
          {availability.isError
            ? t`Could not check guest access. Please try again.`
            : t`This session is unavailable or does not allow guests.`}
        </p>
        <div className='flex flex-wrap gap-3'>
          {availability.isError && (
            <Button
              disabled={availability.isFetching}
              onClick={() => availability.refetch()}>
              {t`Retry`}
            </Button>
          )}
          {signedIn ? (
            <SignOutButton />
          ) : (
            <Button variant='outline' asChild>
              <Link to='/login'>{t`Sign in`}</Link>
            </Button>
          )}
        </div>
      </SessionEntry>
    );

  return (
    <SessionEntry title={t`Join as a guest`}>
      <p className='text-muted-foreground'>{t`Choose a display name to join this session.`}</p>
      <form
        className='grid w-full gap-4'
        onSubmit={async (event) => {
          event.preventDefault();
          form.handleSubmit();
        }}>
        <form.AppForm>
          <form.AppField name='name'>
            {({ TextField }) => <TextField label={t`Name`} />}
          </form.AppField>
          <SubmitButton
            className='h-11'
            disabled={!name.trim()}>{t`Join session`}</SubmitButton>
          {signedIn && <SignOutButton />}
        </form.AppForm>
      </form>
      <p className='border-t pt-4 text-sm text-muted-foreground'>{t`Signing out and rejoining creates a new guest identity.`}</p>
    </SessionEntry>
  );
}
