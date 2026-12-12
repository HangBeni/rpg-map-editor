import { useLingui } from '@lingui/react/macro';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, Home } from 'lucide-react';

import { Button } from '@/components/ui/button';

export default function NotFoundComponent() {
  const { t } = useLingui();
  return (
    <div className='flex min-h-svh items-center justify-center px-4 py-8'>
      <div className='pxl-scroll w-full max-w-xl text-center'>
        <h1 className='mb-3 text-2xl text-balance sm:text-3xl'>
          <span className='mb-3 block text-6xl tracking-tight text-primary sm:text-8xl'>
            404
          </span>
          {t`Page Not Found`}
        </h1>
        <p className='mx-auto mb-6 max-w-md text-pretty text-muted-foreground'>
          {t`
            The page you're looking for doesn't exist or has been moved. Let's
            get you back on track.
          `}
        </p>

        <div className='flex flex-col justify-center gap-3 sm:flex-row'>
          <Button asChild className='min-h-11 sm:min-w-40'>
            <Link to='/'>
              <Home aria-hidden className='size-4' />
              {t`Go Home`}
            </Link>
          </Button>
          <Button asChild variant='outline' className='min-h-11 sm:min-w-40'>
            <Link to='..'>
              <ArrowLeft aria-hidden className='size-4' />
              {t`Go Back`}
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
