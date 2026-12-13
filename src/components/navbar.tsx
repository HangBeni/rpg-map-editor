import { useLingui } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { Link, useRouteContext, useLocation } from '@tanstack/react-router';
import { LayoutDashboard, Images } from 'lucide-react';

import { LanguageSwitcher } from '@/components/language-switcher';
import SignOutButton from '@/components/sign-out-button';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { Avatar } from '@/components/ui/avatar';

const navLinkClass =
  'inline-flex size-9 shrink-0 items-center justify-center border-b-2 border-transparent text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground aria-[current=page]:border-primary aria-[current=page]:bg-primary/10 aria-[current=page]:font-semibold aria-[current=page]:text-primary sm:w-auto sm:px-3';

export function Navbar() {
  const { t } = useLingui();
  const { auth, trpc } = useRouteContext({ from: '/_protected' });
  const { pathname } = useLocation();
  const isSettings = pathname.startsWith('/settings');
  const isDashboard = pathname === '/' || pathname.startsWith('/dashboard');
  const isAssets = pathname.startsWith('/settings/assets');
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
      <nav className='flex min-w-0 items-center gap-1'>
        <Link
          to='/'
          aria-label='Realm Forge'
          className='mr-1 flex shrink-0 items-center gap-2 md:mr-4'>
          <span className='pxl-crest flex size-8 items-center justify-center'>
            <img alt='' className='size-5' src='/favicon.svg' />
          </span>
          <span className='pxl-brand hidden md:block'>Realm Forge</span>
        </Link>
        <Link
          to='/dashboard'
          search={
            pathname.startsWith('/token/') ? { types: ['tokens'] } : undefined
          }
          aria-current={isDashboard ? 'page' : undefined}
          className={navLinkClass}>
          <LayoutDashboard className='size-5 sm:hidden' />
          <span className='sr-only sm:not-sr-only'>{t`Dashboard`}</span>
        </Link>
        <Link
          to='/settings/assets'
          aria-current={isAssets ? 'page' : undefined}
          className={navLinkClass}>
          <Images className='size-5 sm:hidden' />
          <span className='sr-only sm:not-sr-only'>{t`Assets`}</span>
        </Link>
      </nav>
      <div className='flex shrink-0 items-center gap-1 sm:gap-3'>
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
