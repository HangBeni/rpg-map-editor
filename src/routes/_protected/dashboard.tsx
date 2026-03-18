import { useLingui } from '@lingui/react/macro';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/_protected/dashboard')({
  component: RouteComponent,
});

function RouteComponent() {
  const { auth } = Route.useRouteContext();
  const { t } = useLingui();

  return (
    <div className='flex flex-col gap-2'>
      <h3>{t`Welcome Protected: ${auth?.user.name}`}</h3>
    </div>
  );
}
