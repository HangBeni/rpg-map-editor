import { useLingui } from '@lingui/react/macro';
import { useLiveQuery } from '@tanstack/react-db';
import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';

import { useMapSharedWith } from '@/collections/test-presence';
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
  const sharedMaps = useMapSharedWith();
  const { data } = useLiveQuery((query) => query.from({ sharedMaps }));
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
      <div>
        {data.length > 0 && (
          <div>
            <h2 className='text-lg font-bold'>{t`Shared Maps`}</h2>
            <ul className='flex flex-col gap-1'>
              {data.map((map) => (
                <li key={map.mapId} className='flex gap-2'>
                  {map.mapName}
                  <p>{map.sharedUserCount}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <Outlet />
    </div>
  );
}
