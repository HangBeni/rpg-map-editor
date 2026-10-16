import type { ErrorComponentProps } from '@tanstack/react-router';
import {
  ErrorComponent,
  Link,
  rootRouteId,
  useMatch,
  useRouter,
} from '@tanstack/react-router';

import { Button, buttonVariants } from '@/components/ui/button';

export default function DefaultCatchBoundary({ error }: ErrorComponentProps) {
  const router = useRouter();
  const isRoot = useMatch({
    strict: false,
    select: (state) => state.id === rootRouteId,
  });

  console.error(error);

  return (
    <div className='pxl-scroll mx-auto mt-12 flex max-w-2xl min-w-0 flex-1 flex-col items-center justify-center gap-6 p-4'>
      <ErrorComponent error={error} />
      <div className='flex flex-wrap items-center gap-2'>
        <Button
          type='button'
          onClick={() => {
            router.invalidate();
          }}>
          Try Again
        </Button>
        {isRoot ? (
          <Link to='/' className={buttonVariants({ variant: 'outline' })}>
            Home
          </Link>
        ) : (
          <Link
            to='/'
            className={buttonVariants({ variant: 'outline' })}
            onClick={(e) => {
              e.preventDefault();
              window.history.back();
            }}>
            Go Back
          </Link>
        )}
      </div>
    </div>
  );
}
