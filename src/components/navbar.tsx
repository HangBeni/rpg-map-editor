import { useLingui } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { Link, useRouteContext, useMatchRoute } from '@tanstack/react-router';

import { LanguageSwitcher } from '@/components/language-switcher';
import SignOutButton from '@/components/sign-out-button';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { Avatar } from '@/components/ui/avatar';
import { cn } from '@/utils';

import { buttonVariants } from './ui/button';

export function Navbar() {
  const { t } = useLingui();
  const { auth, trpc } = useRouteContext({ from: '/_protected' });
  const matchRoute = useMatchRoute();
  const isSettings = !!matchRoute({ from: '/settings' });
  const { data: me } = useQuery(
    trpc.user.me.queryOptions(undefined, {
      initialData: auth
        ? {
            id: auth.user.id,
            name: auth.user.name,
            email: auth.user.email,
            username: null,
            displayUsername: null,
            showName: false,
            image: null,
          }
        : undefined,
    })
  );

  return (
    <header className='pxl-masthead sticky top-0 z-50 flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background px-2 sm:px-4'>
      <div className='flex min-w-0 items-center gap-2'>
        <Link
          to='/'
          className='pxl-crest flex size-8 shrink-0 items-center justify-center rounded-md'>
          <img alt='' className='size-5' src='/favicon.svg' />
        </Link>
        <Link to='/' className='pxl-brand hidden truncate sm:block'>
          Realm Forge
        </Link>
        {isSettings && (
          <Link
            to='/dashboard'
            className={cn('pxl-nav-link', buttonVariants({ variant: 'link' }))}
            viewTransition>
            {t`Dashboard`}
          </Link>
        )}
      </div>
      <div className='flex shrink-0 items-center gap-3'>
        {isSettings ? (
          <Avatar src={me?.image} name={me?.name} className='size-8 text-xs' />
        ) : (
          <Link
            to='/settings'
            aria-label={t`Settings`}
            className='rounded-full transition-opacity hover:opacity-80'>
            <Avatar
              src={me?.image}
              name={me?.name}
              className='size-8 text-xs'
            />
          </Link>
        )}
        <LanguageSwitcher />
        <ThemeSwitcher />
        <SignOutButton />
      </div>
    </header>
  );
}
