import { useLingui } from '@lingui/react/macro';
import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';

import { LanguageSwitcher } from '@/components/language-switcher';
import SignOutButton from '@/components/sign-out-button';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { Button } from '@/components/ui/button';
import { mapBrowsingSearchDefaults } from '@/utils/schemas/browsing';

export const Route = createFileRoute('/_protected')({
  component: RouteComponent,
  beforeLoad: ({ context: { auth } }) => {
    if (!auth) {
      throw redirect({
        to: '/login',
      });
    }
    return {
      auth,
    };
  },
});
function RouteComponent() {
  const { t } = useLingui();
  return (
    <div className='flex flex-col gap-2 p-2'>
      <div className='flex gap-2'>
        <LanguageSwitcher />
        <ThemeSwitcher />
      </div>
      <div className='flex flex-wrap gap-2'>
        <Route.Link to='/dashboard' search={mapBrowsingSearchDefaults}>
          <Button variant='outline' type='button'>
            {t`Dashboard`}
          </Button>
        </Route.Link>
        <SignOutButton />
      </div>
      <Outlet />
    </div>
  );
}
