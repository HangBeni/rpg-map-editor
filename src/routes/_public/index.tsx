import { Trans } from '@lingui/react/macro';
import { createFileRoute } from '@tanstack/react-router';

import SignOutButton from '@/components/sign-out-button';
import { Button } from '@/components/ui/button';
import { mapBrowsingSearchDefaults } from '@/utils/schemas/browsing';

export const Route = createFileRoute('/_public/')({
  component: RouteComponent,
});

function RouteComponent() {
  const { auth } = Route.useRouteContext();

  return (
    <div className='flex flex-col gap-2'>
      {auth?.user ? (
        <>
          <div className='flex gap-2'>
            <Route.Link search={mapBrowsingSearchDefaults} to='/dashboard'>
              <Button variant='outline' type='button'>
                <Trans>Dashboard</Trans>
              </Button>
            </Route.Link>
            <SignOutButton />
          </div>
          <h3>
            <Trans>Welcome Public {auth.user.name}!</Trans>
          </h3>
        </>
      ) : (
        <>
          <div className='flex gap-2'>
            <Route.Link to='/login'>
              <Button type='button' variant='outline'>
                <Trans>Sign In</Trans>
              </Button>
            </Route.Link>
          </div>
          <h3>
            <Trans>Welcome Public!</Trans>
          </h3>
        </>
      )}
    </div>
  );
}
