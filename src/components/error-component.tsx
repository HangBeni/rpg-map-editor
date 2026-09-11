import { useLingui } from '@lingui/react/macro';
import type { ErrorComponentProps } from '@tanstack/react-router';
import { Link, rootRouteId, useMatch, useRouter } from '@tanstack/react-router';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';

export default function ErrorComponent({ error }: ErrorComponentProps) {
  const { t } = useLingui();
  const router = useRouter();
  const isRoot = useMatch({
    strict: false,
    select: (state) => state.id === rootRouteId,
  });
  const message = error instanceof Error ? error.message : undefined;
  console.error(error);
  return (
    <div className='flex min-h-screen items-center justify-center bg-background px-4'>
      <div className='w-full max-w-2xl text-center'>
        <div className='mb-8 flex justify-center'>
          <div className='rounded-full bg-destructive/10 p-6'>
            <AlertTriangle className='h-16 w-16 text-destructive' />
          </div>
        </div>

        <h1 className='mb-4 text-4xl font-bold text-balance text-foreground'>
          {t`Something went wrong`}
        </h1>
        <p className='mx-auto mb-8 max-w-md text-lg text-pretty text-muted-foreground'>
          {t`
            We encountered an unexpected error. Don't worry, our team has been
            notified and we're working on it.
          `}
        </p>

        {process.env.NODE_ENV === 'development' && message && (
          <div className='mb-8 rounded-lg border border-border bg-muted/50 p-4 text-left'>
            <p className='font-mono text-xs break-all text-muted-foreground'>
              {message}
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
            {t`Try Again`}
          </Button>
          {isRoot ? (
            <Link to='/' className='flex items-center gap-2'>
              <Button
                variant='outline'
                size='lg'
                className='min-w-40 bg-transparent'>
                <Home className='h-4 w-4' />
                {t`Go Home`}
              </Button>
            </Link>
          ) : (
            <Link to='..' className='flex items-center gap-2'>
              <Button
                variant='outline'
                size='lg'
                className='min-w-40 bg-transparent'>
                <Home className='h-4 w-4' />
                {t`Go Back`}
              </Button>
            </Link>
          )}
        </div>

        <div className='mt-12 rounded-lg border border-border bg-muted/50 p-6'>
          <h3 className='mb-2 font-semibold text-foreground'>
            {t`Need immediate assistance?`}
          </h3>
          <p className='text-sm text-muted-foreground'>
            {t`
              If this problem persists, please contact our support team with the
              error details above.
            `}
          </p>
        </div>
      </div>
    </div>
  );
}
