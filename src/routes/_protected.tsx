import { useLingui } from '@lingui/react/macro';
import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';

import { LanguageSwitcher } from '@/components/language-switcher';
import SignOutButton from '@/components/sign-out-button';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { Button } from '@/components/ui/button';

export const Route = createFileRoute('/_protected')({
  component: RouteComponent,
  beforeLoad: ({ context: { auth } }) => {
    if (!auth) {
      throw redirect({ to: '/login' });
    }
  },
});

function RouteComponent() {
  const { t } = useLingui();
  return (
    <div className='flex flex-col gap-2 p-2'>
      <h1 className='font-bold text-2xl'>JUST SAP IT! Start Protected</h1>
      <div className='flex gap-2'>
        <LanguageSwitcher />
        <ThemeSwitcher />
      </div>
      <div className='flex gap-2'>
        <Route.Link to='/'>
          <Button variant='outline' type='button'>
            {t`Public`}
          </Button>
        </Route.Link>
        <Route.Link to='/dashboard'>
          <Button variant='outline' type='button'>
            {t`Dashboard`}
          </Button>
        </Route.Link>
        <Route.Link to='/test'>
          <Button variant='outline' type='button'>
            {t`Test`}
          </Button>
        </Route.Link>
        <SignOutButton />
      </div>
      <Outlet />
    </div>
  );
}
