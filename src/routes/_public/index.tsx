import { useLingui } from '@lingui/react/macro';
import { createFileRoute } from '@tanstack/react-router';

import SignOutButton from '@/components/sign-out-button';
import { Button } from '@/components/ui/button';
import { mapBrowsingSearchDefaults } from '@/utils/schemas/browsing';

export const Route = createFileRoute('/_public/')({
  component: RouteComponent,
});
function RouteComponent() {
  const { t } = useLingui();
  const { auth } = Route.useRouteContext();
  return (
    <div className='flex flex-col gap-2'>
      {auth?.user ? (
        <>
          <div className='flex gap-2'>
            <Route.Link search={mapBrowsingSearchDefaults} to='/dashboard'>
              <Button variant='outline' type='button'>
                {t`Dashboard`}
              </Button>
            </Route.Link>
            <SignOutButton />
          </div>
          <h3>{t`Welcome Public ${auth.user.name}!`}</h3>
        </>
      ) : (
        <>
          <div className='flex gap-2'>
            <Route.Link to='/login'>
              <Button type='button' variant='outline'>
                {t`Sign In`}
              </Button>
            </Route.Link>
          </div>
          <h3>{t`Welcome Public!`}</h3>
        </>
      )}
    </div>
  );
}
