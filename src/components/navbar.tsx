import { useLingui } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { Link, useRouteContext, useMatchRoute } from '@tanstack/react-router';
import { Swords } from 'lucide-react';

import { LanguageSwitcher } from '@/components/language-switcher';
import SignOutButton from '@/components/sign-out-button';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { Avatar } from '@/components/ui/avatar';
import { cn } from '@/utils';

import { buttonVariants } from './ui/button';

export function Navbar() {
  const { t } = useLingui();
  const { auth, trpc } = useRouteContext({ from: '/_protected' });
  // On /settings the avatar is plain: linking to the current route is a no-op.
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
            showName: false,
            image: null,
          }
        : undefined,
    })
  );

  return (
    <header className='pxl-masthead sticky top-0 z-50 flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background px-2 sm:px-4'>
      <div className='flex min-w-0 items-center gap-2'>
        <div className='pxl-crest hidden size-8 shrink-0 items-center justify-center rounded-md sm:flex'>
          <Swords className='size-4' />
        </div>
        <Link to='/' className='pxl-brand truncate'>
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
      <div className='flex shrink-0 items-center gap-1'>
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
