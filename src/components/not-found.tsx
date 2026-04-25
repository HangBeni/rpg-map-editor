import { Trans } from '@lingui/react/macro';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, Home, Search } from 'lucide-react';

import { Button } from '@/components/ui/button';

export default function NotFoundComponent() {
  return (
    <div className='flex min-h-screen items-center justify-center bg-background px-4'>
      <div className='w-full max-w-2xl text-center'>
        <div className='mb-8'>
          <h1 className='font-bold text-9xl text-primary tracking-tight'>
            404
          </h1>
          <div className='mx-auto mt-2 h-1 w-24 rounded-full bg-primary/20' />
        </div>

        <h2 className='mb-4 text-balance font-bold text-3xl text-foreground'>
          <Trans>Page Not Found</Trans>
        </h2>
        <p className='mx-auto mb-8 max-w-md text-pretty text-lg text-muted-foreground'>
          <Trans>
            The page you're looking for doesn't exist or has been moved. Let's
            get you back on track.
          </Trans>
        </p>

        <div className='flex flex-col items-center justify-center gap-4 sm:flex-row'>
          <Link to='/' className='flex items-center gap-2'>
            <Button size='lg' className='min-w-40'>
              <Home className='h-4 w-4' />
              <Trans>Go Home</Trans>
            </Button>
          </Link>
          <Link to='..' className='flex items-center gap-2'>
            <Button
              variant='outline'
              size='lg'
              className='min-w-40 bg-transparent'>
              <ArrowLeft className='h-4 w-4' />
              <Trans>Go Back</Trans>
            </Button>
          </Link>
        </div>

        <div className='mt-12 rounded-lg border border-border bg-muted/50 p-6'>
          <div className='flex items-start gap-3'>
            <Search className='mt-0.5 h-5 w-5 shrink-0 text-muted-foreground' />
            <div className='text-left'>
              <h3 className='mb-2 font-semibold text-foreground'>
                <Trans>Looking for something specific?</Trans>
              </h3>
              <p className='text-muted-foreground text-sm'>
                <Trans>
                  Try searching from the homepage or check our navigation menu
                  for all available pages.
                </Trans>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
