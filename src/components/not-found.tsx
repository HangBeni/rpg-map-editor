import { useLingui } from '@lingui/react/macro';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, Home, Search } from 'lucide-react';

import { Button } from '@/components/ui/button';

export default function NotFoundComponent() {
  const { t } = useLingui();
  return (
    <div className='flex min-h-screen items-center justify-center bg-background px-4'>
      <div className='pxl-scroll w-full max-w-2xl text-center'>
        <div className='mb-8'>
          <h1 className='text-9xl font-bold tracking-tight text-primary'>
            404
          </h1>
          <div className='mx-auto mt-2 h-1 w-24 rounded-full bg-primary/20' />
        </div>

        <h2 className='mb-4 text-3xl font-bold text-balance text-foreground'>
          {t`Page Not Found`}
        </h2>
        <p className='mx-auto mb-8 max-w-md text-lg text-pretty text-muted-foreground'>
          {t`
            The page you're looking for doesn't exist or has been moved. Let's
            get you back on track.
          `}
        </p>

        <div className='flex flex-col items-center justify-center gap-4 sm:flex-row'>
          <Link to='/' className='flex items-center gap-2'>
            <Button size='lg' className='min-w-40'>
              <Home className='h-4 w-4' />
              {t`Go Home`}
            </Button>
          </Link>
          <Link to='..' className='flex items-center gap-2'>
            <Button
              variant='outline'
              size='lg'
              className='min-w-40 bg-transparent'>
              <ArrowLeft className='h-4 w-4' />
              {t`Go Back`}
            </Button>
          </Link>
        </div>

        <div className='mt-12 rounded-lg border border-border bg-muted/50 p-6'>
          <div className='flex items-start gap-3'>
            <Search className='mt-0.5 h-5 w-5 shrink-0 text-muted-foreground' />
            <div className='text-left'>
              <h3 className='mb-2 font-semibold text-foreground'>
                {t`Looking for something specific?`}
              </h3>
              <p className='text-sm text-muted-foreground'>
                {t`
                  Try searching from the homepage or check our navigation menu
                  for all available pages.
                `}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
