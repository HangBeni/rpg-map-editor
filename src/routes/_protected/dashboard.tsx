import { Trans } from '@lingui/react/macro';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { Compass, LayoutPanelTop, Sparkles } from 'lucide-react';

import UserHeadbar from '@/components/pages/dashboard/user-headbar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { getUserQueryOptions } from '@/utils/auth-utils';

export const Route = createFileRoute('/_protected/dashboard')({
  beforeLoad: async ({ context: { queryClient } }) => {
    const auth = await queryClient.ensureQueryData(getUserQueryOptions());
    if (!auth?.user) {
      throw redirect({ to: '/login' });
    }
    return { auth };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { auth } = Route.useRouteContext();

  return (
    <div className='rounded-3xl border bg-muted/20 p-4 sm:p-6'>
      <div className='relative flex flex-col gap-6'>
        <UserHeadbar className='absolute top-2 -left-2' />

        <div className='grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]'>
          <Card className='border-border/70 bg-background shadow-none'>
            <CardContent className='flex min-h-105 flex-col justify-between gap-10 p-6 sm:p-8'>
              <div className='space-y-5'>
                <Badge
                  variant='outline'
                  className='rounded-full px-3 py-1 text-[11px] uppercase tracking-[0.24em]'>
                  <LayoutPanelTop className='size-3.5' />
                  <Trans>Dashboard</Trans>
                </Badge>

                <div className='space-y-4'>
                  <p className='text-muted-foreground text-xs uppercase tracking-[0.32em]'>
                    <Trans>Workspace</Trans>
                  </p>
                  <h1 className='max-w-3xl font-semibold text-4xl tracking-tight sm:text-5xl lg:text-6xl'>
                    {auth.user.name}
                  </h1>
                  <p className='max-w-2xl text-base text-muted-foreground leading-7'>
                    <Trans>
                      A calm landing space for your maps, sessions, and future
                      tools.
                    </Trans>
                  </p>
                </div>
              </div>

              <div className='grid gap-3 md:grid-cols-3'>
                <div className='rounded-2xl border border-dashed bg-muted/20 p-5'>
                  <Compass className='mb-5 size-4 text-muted-foreground' />
                  <p className='font-medium text-sm'>
                    <Trans>Maps area</Trans>
                  </p>
                  <p className='mt-2 text-muted-foreground text-sm leading-6'>
                    <Trans>
                      Reserved for collections, search, and filters.
                    </Trans>
                  </p>
                </div>

                <div className='rounded-2xl border border-dashed bg-muted/20 p-5'>
                  <Sparkles className='mb-5 size-4 text-muted-foreground' />
                  <p className='font-medium text-sm'>
                    <Trans>Activity area</Trans>
                  </p>
                  <p className='mt-2 text-muted-foreground text-sm leading-6'>
                    <Trans>
                      Leave room for recent sessions and quick actions.
                    </Trans>
                  </p>
                </div>

                <div className='rounded-2xl border border-dashed bg-muted/20 p-5'>
                  <LayoutPanelTop className='mb-5 size-4 text-muted-foreground' />
                  <p className='font-medium text-sm'>
                    <Trans>Extensions</Trans>
                  </p>
                  <p className='mt-2 text-muted-foreground text-sm leading-6'>
                    <Trans>Add widgets here as the dashboard grows.</Trans>
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className='border-border/70 bg-background shadow-none'>
            <CardContent className='flex h-full min-h-105 flex-col justify-between p-6 sm:p-8'>
              <div className='space-y-5'>
                <div className='space-y-2'>
                  <p className='text-muted-foreground text-xs uppercase tracking-[0.28em]'>
                    <Trans>Open canvas</Trans>
                  </p>
                  <h2 className='font-semibold text-3xl tracking-tight'>
                    <Trans>Leave this side flexible.</Trans>
                  </h2>
                </div>

                <p className='max-w-sm text-muted-foreground text-sm leading-7'>
                  <Trans>
                    Keep this column ready for modules like recent maps,
                    collaboration, notes, or live play controls.
                  </Trans>
                </p>
              </div>

              <div className='rounded-2xl border border-dashed bg-muted/20 p-5'>
                <p className='font-medium text-sm'>
                  <Trans>Empty by design</Trans>
                </p>
                <Separator className='my-4' />
                <p className='text-muted-foreground text-sm leading-6'>
                  <Trans>
                    This panel is intentionally quiet so future features have a
                    natural place to land.
                  </Trans>
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
