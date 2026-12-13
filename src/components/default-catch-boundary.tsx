import { useLingui } from '@lingui/react/macro';
import type { ErrorComponentProps } from '@tanstack/react-router';
import { Link, rootRouteId, useMatch, useRouter } from '@tanstack/react-router';

import { Button } from '@/components/ui/button';

export default function DefaultCatchBoundary({ error }: ErrorComponentProps) {
  const { t } = useLingui();
  const router = useRouter();
  const isRoot = useMatch({
    strict: false,
    select: (state) => state.id === rootRouteId,
  });

  console.error(error);
  const message =
    error && typeof error === 'object' && 'message' in error
      ? error.message
      : undefined;

  return (
    <div className='mx-auto max-w-xl px-4 py-12'>
      <div className='pxl-scroll grid grid-cols-1 gap-5 text-center'>
        <div role='alert'>
          <h1 className='text-2xl text-balance'>
            {t`An unexpected error occurred`}
          </h1>
        </div>
        {typeof message === 'string' && message && (
          <details open={import.meta.env.DEV} className='text-left text-sm'>
            <summary className='cursor-pointer px-2 py-3'>{t`Details`}</summary>
            <pre className='max-h-48 overflow-auto bg-muted p-3 text-xs wrap-anywhere whitespace-pre-wrap'>
              {message}
            </pre>
          </details>
        )}
        <div className='flex flex-col justify-center gap-3 sm:flex-row'>
          <Button
            type='button'
            className='min-h-11'
            onClick={() => router.invalidate()}>
            {t`Retry`}
          </Button>
          {isRoot ? (
            <Button asChild variant='outline' className='min-h-11'>
              <Link to='/'>{t`Go Home`}</Link>
            </Button>
          ) : (
            <Button
              type='button'
              variant='outline'
              className='min-h-11'
              onClick={() => window.history.back()}>
              {t`Go Back`}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
