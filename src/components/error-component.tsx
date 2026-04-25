import { Trans } from '@lingui/react/macro';
import type { ErrorComponentProps } from '@tanstack/react-router';
import { Link, rootRouteId, useMatch, useRouter } from '@tanstack/react-router';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';

export default function ErrorComponent({ error }: ErrorComponentProps) {
  const router = useRouter();
  const isRoot = useMatch({
    strict: false,
    select: (state) => state.id === rootRouteId,
  });

  console.error(error);

  return (
    <div className='flex min-h-screen items-center justify-center bg-background px-4'>
      <div className='w-full max-w-2xl text-center'>
        <div className='mb-8 flex justify-center'>
          <div className='rounded-full bg-destructive/10 p-6'>
            <AlertTriangle className='h-16 w-16 text-destructive' />
          </div>
        </div>

        <h1 className='mb-4 text-balance font-bold text-4xl text-foreground'>
          <Trans>Something went wrong</Trans>
        </h1>
        <p className='mx-auto mb-8 max-w-md text-pretty text-lg text-muted-foreground'>
          <Trans>
            We encountered an unexpected error. Don't worry, our team has been
            notified and we're working on it.
          </Trans>
        </p>

        {process.env.NODE_ENV === 'development' && error.message && (
          <div className='mb-8 rounded-lg border border-border bg-muted/50 p-4 text-left'>
            <p className='break-all font-mono text-muted-foreground text-xs'>
              {error.message}
            </p>
          </div>
        )}

        <div className='flex flex-col items-center justify-center gap-4 sm:flex-row'>
          <Button
            onClick={() => {
              router.invalidate();
            }}
            size='lg'
            className='flex min-w-40 items-center gap-2'>
            <RefreshCw className='h-4 w-4' />
            <Trans>Try Again</Trans>
          </Button>
          {isRoot ? (
            <Link to='/' className='flex items-center gap-2'>
              <Button
                variant='outline'
                size='lg'
                className='min-w-40 bg-transparent'>
                <Home className='h-4 w-4' />
                <Trans>Go Home</Trans>
              </Button>
            </Link>
          ) : (
            <Link to='..' className='flex items-center gap-2'>
              <Button
                variant='outline'
                size='lg'
                className='min-w-40 bg-transparent'>
                <Home className='h-4 w-4' />
                <Trans>Go Back</Trans>
              </Button>
            </Link>
          )}
        </div>

        <div className='mt-12 rounded-lg border border-border bg-muted/50 p-6'>
          <h3 className='mb-2 font-semibold text-foreground'>
            <Trans>Need immediate assistance?</Trans>
          </h3>
          <p className='text-muted-foreground text-sm'>
            <Trans>
              If this problem persists, please contact our support team with the
              error details above.
            </Trans>
          </p>
        </div>
      </div>
    </div>
  );
}
