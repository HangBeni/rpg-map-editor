import { useLingui } from '@lingui/react/macro';
import { createFileRoute } from '@tanstack/react-router';

import UserHeadbar from '@/components/dashboard/user-headbar';

export const Route = createFileRoute('/_protected/dashboard')({
  component: RouteComponent,
});

function RouteComponent() {
  const { auth } = Route.useRouteContext();
  const { t } = useLingui();

  return (
    <div className='flex flex-col gap-2'>
      {/* Head bar (Play, new map button) */}
      <UserHeadbar />
      <h3>{t`Welcome Protected: ${auth?.user.name}`}</h3>
      {/* Statistics: Owned and shared maps, Tokens, played sessions */}
      {/* Maps and tokens, search bar with filters, ordering, limit */}
    </div>
  );
}
