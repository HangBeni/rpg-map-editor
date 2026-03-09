import { useLingui } from '@lingui/react/macro';
import { useLiveQuery } from '@tanstack/react-db';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import {
  Clock3Icon,
  CrownIcon,
  Layers3Icon,
  PlusIcon,
  RadioIcon,
  RefreshCcwIcon,
  Share2Icon,
  ShieldIcon,
  UserMinusIcon,
  UsersIcon,
} from 'lucide-react';
import { useState } from 'react';
import { ulid } from 'ulidx';

import { mapMemberKey } from '@/collections/_shared/keys';
import type { MapRow } from '@/collections/map';
import { createMap, updateMap } from '@/collections/map';
import { removeMapMember, upsertMapMember } from '@/collections/map_member';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { cn, formatDate } from '@/utils';

export const Route = createFileRoute('/_protected/dashboard')({
  component: RouteComponent,
});

type DashboardMapMetadata = {
  demo?: boolean;
  theme?: string;
  summary?: string;
  scene?: string;
  ownerName?: string;
  activity?: string;
  lastActivity?: string;
  lastActivityAt?: string;
  pulseCount?: number;
  collaborators?: string[];
};

const DEMO_SCENES = [
  {
    name: 'Glass Harbor',
    theme: 'Neon docks',
    scene: 'Shipping lanes with moving cover and elevation changes',
    summary: 'Fresh demo map inserted from the dashboard collection layer.',
  },
  {
    name: 'Ash Court',
    theme: 'Collapsed palace',
    scene: 'Broken throne room, hidden balconies, fast sightline shifts',
    summary: 'Used to show instant stat updates and owned/shared regrouping.',
  },
  {
    name: 'Copper Warren',
    theme: 'Subterranean chase',
    scene: 'Narrow tunnels, pressure doors, rotating patrol routes',
    summary:
      'Another local insert to show collection reactivity without refresh.',
  },
] as const;

function RouteComponent() {
  const { auth, collections, trpc } = Route.useRouteContext();
  const { t } = useLingui();
  const { data: maps = [], isLoading, isError } = useLiveQuery(collections.map);
  const { data: shareTargets = [] } = useQuery(
    trpc.user.shareTargets.queryOptions()
  );
  const [isCreatingDemoMap, setIsCreatingDemoMap] = useState(false);
  const [isPulsing, setIsPulsing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const ownedMaps = maps.filter((map) => map.ownerId === auth?.user.id);
  const sharedMaps = maps.filter((map) => map.ownerId !== auth?.user.id);
  const totalPulseCount = maps.reduce((total, map) => {
    const metadata = getDashboardMetadata(map);
    return total + (metadata.pulseCount ?? 0);
  }, 0);
  const latestMap = maps[0];

  const handleCreateDemoMap = async () => {
    if (!auth?.user) {
      return;
    }

    setIsCreatingDemoMap(true);
    setErrorMessage(null);

    const template = DEMO_SCENES[ownedMaps.length % DEMO_SCENES.length];
    if (!template) {
      setErrorMessage('No demo map template is available');
      setIsCreatingDemoMap(false);
      return;
    }

    try {
      await createMap(collections.map, {
        id: ulid(),
        name: `${template.name} ${ownedMaps.length + 1}`,
        width: 72 + ownedMaps.length * 4,
        height: 56 + ownedMaps.length * 4,
        chunkSize: 16,
        metadata: {
          demo: true,
          theme: template.theme,
          scene: template.scene,
          summary: template.summary,
          ownerName: auth.user.name,
          activity: 'Created from dashboard demo controls',
          lastActivity: 'Inserted locally and synced back to the server',
          lastActivityAt: new Date().toISOString(),
          pulseCount: 0,
          collaborators: sharedMaps
            .slice(0, 2)
            .map((map) => map.ownerName ?? 'Guest'),
        },
      });
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Failed to create demo map'
      );
    } finally {
      setIsCreatingDemoMap(false);
    }
  };

  const handlePulseMostRecentOwnedMap = async () => {
    const map = ownedMaps[0];
    if (!map) {
      return;
    }

    setIsPulsing(true);
    setErrorMessage(null);

    try {
      await updateMap(collections.map, map.id, (draft) => {
        const metadata = draft.metadata as DashboardMapMetadata | undefined;
        const pulseCount = (metadata?.pulseCount ?? 0) + 1;

        draft.metadata = {
          ...(metadata ?? {}),
          pulseCount,
          lastActivity: `Pulse ${pulseCount} applied from /dashboard`,
          lastActivityAt: new Date().toISOString(),
        };
      });
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Failed to pulse demo activity'
      );
    } finally {
      setIsPulsing(false);
    }
  };

  return (
    <div className='space-y-6 pb-10'>
      <section className='relative overflow-hidden rounded-[28px] border border-emerald-500/20 bg-[radial-gradient(circle_at_top_left,rgba(16,185,129,0.24),transparent_30%),radial-gradient(circle_at_bottom_right,rgba(59,130,246,0.2),transparent_35%),linear-gradient(135deg,rgb(2,6,23),rgb(15,23,42)_48%,rgb(6,78,59))] p-6 text-white shadow-2xl shadow-emerald-950/20 md:p-8'>
        <div className='absolute inset-y-0 right-0 w-1/3 bg-[linear-gradient(180deg,rgba(255,255,255,0.08),transparent)] blur-3xl' />
        <div className='relative space-y-6'>
          <div className='flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between'>
            <div className='space-y-3'>
              <Badge className='border-white/15 bg-white/10 text-white hover:bg-white/10'>
                <RadioIcon className='size-3.5' />
                Live collection demo
              </Badge>
              <div className='space-y-2'>
                <h1 className='max-w-3xl font-semibold text-3xl tracking-tight md:text-4xl'>
                  {t`Dashboard Control Room for ${auth?.user.name}`}
                </h1>
                <p className='max-w-2xl text-slate-200 text-sm md:text-base'>
                  Demo accounts now ship with owned and shared maps so the
                  dashboard can show reactive list regrouping, live counters,
                  and immediate optimistic updates.
                </p>
              </div>
            </div>

            <div className='grid gap-2 sm:grid-cols-2'>
              <Button
                className='border-white/15 bg-white/10 text-white shadow-none hover:bg-white/15'
                onClick={handleCreateDemoMap}
                loading={isCreatingDemoMap}
                type='button'>
                <PlusIcon />
                Create owned demo map
              </Button>
              <Button
                className='border-white/15 bg-white/10 text-white shadow-none hover:bg-white/15'
                disabled={!ownedMaps.length}
                onClick={handlePulseMostRecentOwnedMap}
                loading={isPulsing}
                type='button'>
                <RefreshCcwIcon />
                Pulse latest owned map
              </Button>
            </div>
          </div>

          <div className='grid gap-3 md:grid-cols-2 xl:grid-cols-4'>
            <CredentialCard
              active={auth?.user.email === 'admin@justsapit.hu'}
              label='Admin demo'
              value='admin@justsapit.hu'
              secret='admin-password'
            />
            <CredentialCard
              active={auth?.user.email === 'user@justsapit.hu'}
              label='User demo'
              value='user@justsapit.hu'
              secret='user-password'
            />
            <SignalCard
              icon={Layers3Icon}
              label='Accessible maps'
              value={String(maps.length)}
              hint='Owned + shared rows from the map collection'
            />
            <SignalCard
              icon={Clock3Icon}
              label='Latest activity'
              value={
                latestMap
                  ? formatDate(latestMap.updatedAt, true)
                  : 'No activity yet'
              }
              hint={
                latestMap
                  ? latestMap.name
                  : 'Create a demo map to populate this'
              }
            />
          </div>
        </div>
      </section>

      {errorMessage ? (
        <Alert variant='destructive'>
          <AlertTitle>Dashboard action failed</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      <div className='grid gap-4 md:grid-cols-2 xl:grid-cols-4'>
        <StatCard
          icon={CrownIcon}
          label='Owned maps'
          value={ownedMaps.length}
          tone='emerald'
        />
        <StatCard
          icon={UsersIcon}
          label='Shared maps'
          value={sharedMaps.length}
          tone='sky'
        />
        <StatCard
          icon={ShieldIcon}
          label='Current role'
          value={auth?.user.role ?? 'unknown'}
          tone='amber'
        />
        <StatCard
          icon={RadioIcon}
          label='Pulse events'
          value={totalPulseCount}
          tone='rose'
        />
      </div>

      <div className='grid gap-6 xl:grid-cols-2'>
        <MapListCard
          description='Maps owned by the signed-in account. Creating a demo map inserts here immediately and updates the summary cards above.'
          emptyText='No owned maps yet. Create one from the hero controls to verify local reactivity.'
          maps={ownedMaps}
          shareTargets={shareTargets}
          title='Owned maps'
        />
        <MapListCard
          description='Maps shared from another account. These rows prove that admin and user users see a different split on the same dashboard route.'
          emptyText='No shared maps are available for this user.'
          maps={sharedMaps}
          shareTargets={shareTargets}
          title='Shared maps'
        />
      </div>

      {isLoading ? (
        <p className='text-muted-foreground text-sm'>
          Loading dashboard maps...
        </p>
      ) : null}
      {isError ? (
        <p className='text-destructive text-sm'>
          Failed to load the reactive map collection.
        </p>
      ) : null}
    </div>
  );
}

function CredentialCard({
  active,
  label,
  value,
  secret,
}: {
  active: boolean;
  label: string;
  value: string;
  secret: string;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border px-4 py-3 backdrop-blur-sm',
        active
          ? 'border-emerald-300/40 bg-emerald-300/15'
          : 'border-white/10 bg-white/5'
      )}>
      <p className='text-slate-300 text-xs uppercase tracking-[0.28em]'>
        {label}
      </p>
      <p className='mt-2 font-medium text-sm text-white'>{value}</p>
      <p className='mt-1 text-slate-300 text-xs'>{secret}</p>
    </div>
  );
}

function SignalCard({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Layers3Icon;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className='rounded-2xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm'>
      <div className='flex items-center gap-2 text-slate-200'>
        <Icon className='size-4' />
        <p className='text-xs uppercase tracking-[0.24em]'>{label}</p>
      </div>
      <p className='mt-3 font-semibold text-2xl text-white'>{value}</p>
      <p className='mt-1 text-slate-300 text-xs'>{hint}</p>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof Layers3Icon;
  label: string;
  value: number | string;
  tone: 'emerald' | 'sky' | 'amber' | 'rose';
}) {
  const toneClasses = {
    emerald: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700',
    sky: 'border-sky-500/20 bg-sky-500/10 text-sky-700',
    amber: 'border-amber-500/20 bg-amber-500/10 text-amber-700',
    rose: 'border-rose-500/20 bg-rose-500/10 text-rose-700',
  };

  return (
    <Card className='gap-4 border-border/70 py-5'>
      <CardContent className='flex items-center justify-between px-5'>
        <div>
          <p className='text-muted-foreground text-sm'>{label}</p>
          <p className='mt-1 font-semibold text-3xl tracking-tight'>{value}</p>
        </div>
        <div className={cn('rounded-2xl border p-3', toneClasses[tone])}>
          <Icon className='size-5' />
        </div>
      </CardContent>
    </Card>
  );
}

function MapListCard({
  title,
  description,
  maps,
  emptyText,
  shareTargets,
}: {
  title: string;
  description: string;
  maps: MapRow[];
  emptyText: string;
  shareTargets: ShareTarget[];
}) {
  const { auth } = Route.useRouteContext();

  return (
    <Card className='gap-0 overflow-hidden border-border/70 py-0'>
      <CardHeader className='border-b bg-muted/20 py-5'>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className='space-y-4 px-6 py-5'>
        {maps.length ? (
          maps.map((map, index) => {
            return (
              <div key={map.id} className='space-y-4'>
                <MapCard
                  canManageAccess={map.ownerId === auth?.user.id}
                  map={map}
                  shareTargets={shareTargets}
                />
                {index < maps.length - 1 ? <Separator /> : null}
              </div>
            );
          })
        ) : (
          <div className='rounded-2xl border border-border/70 border-dashed px-4 py-8 text-center text-muted-foreground text-sm'>
            {emptyText}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

type ShareTarget = {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'user';
};

function MapCard({
  map,
  shareTargets,
  canManageAccess,
}: {
  map: MapRow;
  shareTargets: ShareTarget[];
  canManageAccess: boolean;
}) {
  const { collections } = Route.useRouteContext();
  const metadata = getDashboardMetadata(map);
  const memberCollection = collections.mapMember.forMap(map.id);
  const { data: members = [] } = useLiveQuery(memberCollection);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const membersByUserId = new Map(
    members.map((member) => [member.userId, member])
  );
  const activeShareTargets = shareTargets.filter((target) =>
    membersByUserId.has(target.id)
  );

  const handleShare = async (target: ShareTarget) => {
    setBusyKey(`share:${map.id}:${target.id}`);
    setLocalError(null);

    try {
      await upsertMapMember(memberCollection, {
        mapId: map.id,
        userId: target.id,
        role: 'viewer',
      });
    } catch (error) {
      setLocalError(
        error instanceof Error ? error.message : 'Failed to share map access'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleRevoke = async (target: ShareTarget) => {
    setBusyKey(`revoke:${map.id}:${target.id}`);
    setLocalError(null);

    try {
      await removeMapMember(
        memberCollection,
        mapMemberKey({ mapId: map.id, userId: target.id })
      );
    } catch (error) {
      setLocalError(
        error instanceof Error ? error.message : 'Failed to revoke map access'
      );
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className='rounded-2xl border border-border/60 bg-background/60 p-4'>
      <div className='flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between'>
        <div className='space-y-3'>
          <div className='flex flex-wrap items-center gap-2'>
            <h3 className='font-medium text-lg tracking-tight'>{map.name}</h3>
            <Badge variant='outline'>{map.accessType ?? 'owned'}</Badge>
            <Badge variant='secondary'>{map.currentUserRole ?? 'owner'}</Badge>
            {metadata.demo ? <Badge>demo</Badge> : null}
          </div>
          <p className='max-w-2xl text-muted-foreground text-sm'>
            {metadata.summary ?? 'No summary attached to this map yet.'}
          </p>
        </div>
        <div className='flex flex-col items-start gap-2 text-sm lg:items-end'>
          <span className='font-medium'>
            {map.width} x {map.height}
          </span>
          <span className='text-muted-foreground'>
            Chunk size {map.chunkSize}
          </span>
        </div>
      </div>

      <div className='mt-4 grid gap-3 text-muted-foreground text-sm sm:grid-cols-2'>
        <InfoLine
          label='Owner'
          value={map.ownerName ?? metadata.ownerName ?? 'Unknown'}
        />
        <InfoLine label='Theme' value={metadata.theme ?? 'Not specified'} />
        <InfoLine label='Scene' value={metadata.scene ?? 'Not specified'} />
        <InfoLine
          label='Last activity'
          value={
            metadata.lastActivityAt
              ? `${metadata.lastActivity ?? metadata.activity ?? 'Updated'} · ${formatDate(metadata.lastActivityAt, true)}`
              : (metadata.activity ?? formatDate(map.updatedAt, true))
          }
        />
      </div>

      <div className='mt-5 rounded-2xl border border-border/70 bg-muted/20 p-4'>
        <div className='flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between'>
          <div className='space-y-2'>
            <p className='font-medium text-sm'>Access control</p>
            <p className='text-muted-foreground text-sm'>
              {canManageAccess
                ? 'Share this map with the demo counterpart account or revoke access instantly.'
                : 'This map was shared with you by its owner.'}
            </p>
          </div>
          {activeShareTargets.length ? (
            <div className='flex flex-wrap gap-2'>
              {activeShareTargets.map((target) => {
                const member = membersByUserId.get(target.id);
                return (
                  <Badge key={target.id} variant='secondary'>
                    {target.name} · {member?.role ?? 'viewer'}
                  </Badge>
                );
              })}
            </div>
          ) : (
            <Badge variant='outline'>No extra members</Badge>
          )}
        </div>

        {localError ? (
          <p className='mt-3 text-destructive text-sm'>{localError}</p>
        ) : null}

        {canManageAccess ? (
          <div className='mt-4 flex flex-wrap gap-2'>
            {shareTargets.map((target) => {
              const member = membersByUserId.get(target.id);
              const shareKey = `share:${map.id}:${target.id}`;
              const revokeKey = `revoke:${map.id}:${target.id}`;

              return member ? (
                <Button
                  key={target.id}
                  disabled={busyKey !== null}
                  loading={busyKey === revokeKey}
                  onClick={() => handleRevoke(target)}
                  size='sm'
                  type='button'
                  variant='outline'>
                  <UserMinusIcon />
                  Revoke {target.name}
                </Button>
              ) : (
                <Button
                  key={target.id}
                  disabled={busyKey !== null}
                  loading={busyKey === shareKey}
                  onClick={() => handleShare(target)}
                  size='sm'
                  type='button'>
                  <Share2Icon />
                  Share with {target.name}
                </Button>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function InfoLine({ label, value }: { label: string; value: string }) {
  return (
    <div className='space-y-1'>
      <p className='text-[11px] uppercase tracking-[0.24em]'>{label}</p>
      <p className='text-foreground text-sm'>{value}</p>
    </div>
  );
}

function getDashboardMetadata(map: MapRow): DashboardMapMetadata {
  return (map.metadata ?? {}) as DashboardMapMetadata;
}
