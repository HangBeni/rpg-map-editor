import { i18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';

import { Avatar } from '@/components/ui/avatar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { TemplatePresencePeer } from '@/server/presence';
import { cn } from '@/utils';
import { getUserDisplayLabel } from '@/utils/name';

/** Maps a form field name to a human label, e.g. `metadata.type` -> "Type". */
export function describeField(name: string): string {
  const key = name.split('.').slice(0, 2).join('.');
  switch (key) {
    case 'name':
      return i18n.t(msg`Name`);
    case 'description':
      return i18n.t(msg`Description`);
    case 'public':
      return i18n.t(msg`Visibility`);
    case 'iconAssetId':
      return i18n.t(msg`Icon`);
    case 'metadata.type':
      return i18n.t(msg`Type`);
    case 'metadata.stepCount':
      return i18n.t(msg`Movement`);
    case 'metadata.gridSize':
      return i18n.t(msg`Grid size`);
    case 'metadata.inventory':
      return i18n.t(msg`Inventory`);
    case 'metadata.abilities':
      return i18n.t(msg`Abilities`);
    case 'metadata.customGroups':
      return i18n.t(msg`Custom groups`);
    case 'metadata.extras':
      return i18n.t(msg`Notes & tags`);
    default:
      return key;
  }
}

/**
 * Who is on this sheet right now, and what they are touching.
 * Names are only shown to the template owner; public templates show
 * anonymous "Someone" entries instead. Viewers get the pill only,
 * without the tooltip.
 */
export function TokenPresenceIndicator({
  peers,
  showNames,
  showTooltip = true,
}: {
  peers: TemplatePresencePeer[];
  showNames: boolean;
  showTooltip?: boolean;
}) {
  const { t } = useLingui();
  const { trpc } = useRouteContext({ from: '/_protected/token/$id' });
  const ids = peers.map((peer) => peer.userId);
  const { data: users } = useQuery(
    trpc.user.getByIds.queryOptions(
      { ids },
      { enabled: showNames && ids.length > 0 }
    )
  );
  const editors = peers.filter((peer) => peer.editing);
  const locked = editors.length > 0;
  const heading = locked ? t`Editing this sheet` : t`Viewing this sheet`;
  const label = (peer: TemplatePresencePeer) => {
    if (!showNames) return t`Someone`;
    const user = users?.find((candidate) => candidate.id === peer.userId);
    return user ? getUserDisplayLabel(user) : t`Someone`;
  };
  const pill = (
    <span
      aria-label={`${heading} (${locked ? editors.length : peers.length})`}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs',
        locked
          ? 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-400'
          : 'border-border text-muted-foreground'
      )}
      role='status'>
      <span
        aria-hidden='true'
        className={cn(
          'size-1.5 rounded-full',
          locked ? 'bg-amber-500' : 'bg-green-500'
        )}
      />
      <span aria-live='polite'>{peers.length}</span>
    </span>
  );
  if (!showTooltip) return pill;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{pill}</TooltipTrigger>
      <TooltipContent className='max-w-64' sideOffset={6}>
        <div className='grid gap-1.5'>
          <p className='font-semibold'>{heading}</p>
          <ul className='grid'>
            {peers.map((peer) => (
              <li key={peer.userId} className='flex items-center gap-2'>
                {showNames ? (
                  <Avatar
                    className='size-5 text-[10px]'
                    name={label(peer)}
                    src={users?.find((user) => user.id === peer.userId)?.image}
                  />
                ) : (
                  <span
                    aria-hidden='true'
                    className='size-5 shrink-0 rounded-full bg-muted'
                  />
                )}
                <span>
                  {label(peer)}
                  {peer.editing && peer.fields[0] && (
                    <span className='text-muted-foreground'>
                      {' · '}
                      {describeField(peer.fields[0])}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
