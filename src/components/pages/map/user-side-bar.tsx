import { useLingui } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { MessageSquare, Send, Users } from 'lucide-react';

import { Accordion } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { MapRole } from '@/db/schemas/enums/validation';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import { cn } from '@/utils';
import type { ParsedCell } from '@/utils/editor-types';

import { EditorSidePanel, SidebarPanel } from './editor-sidebar';
import { EmptyPanelText } from './empty-panel-text';

function SharedWithList({
  members,
}: {
  members: { id: string; name: string; role: MapRole }[] | undefined;
}) {
  const { t } = useLingui();

  const roleLabels: Record<MapRole, string> = {
    gm: t`GM`,
    owner: t`Owner`,
    player: t`Player`,
    viewer: t`Viewer`,
  };

  if (!members || members.length <= 1) {
    return <EmptyPanelText>{t`No shared users yet.`}</EmptyPanelText>;
  }

  return (
    <ul className='space-y-1'>
      {members.map((member) => (
        <li
          className='flex items-center justify-between gap-2'
          key={member.id}>
          <span className='truncate text-sm text-zinc-200'>
            {member.name}
          </span>
          <Badge
            variant='secondary'
            className='bg-zinc-700 px-1.5 text-[10px] text-zinc-300'>
            {roleLabels[member.role]}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

export function EditorSidebarContent({
  className,
  map,
  scrollAreaClassName,
  selectedCell,
}: {
  className?: string;
  map?: MapWithChunks;
  scrollAreaClassName?: string;
  selectedCell: ParsedCell | null;
}) {
  const { t } = useLingui();
  const { trpc } = useRouteContext({
    from: '/_protected/map/$id',
  });
  const { data: members } = useQuery({
    ...trpc.map.sharedWith.queryOptions(map?.id ?? ''),
    enabled: !!map,
  });
  const sharedCount = Math.max((members?.length ?? 1) - 1, 0);

  return (
    <div className={cn('flex min-h-0 flex-1 flex-col', className)}>
      <ScrollArea className={cn('min-h-0 flex-1', scrollAreaClassName)}>
        <div className='mt-7 space-y-2 p-2 sm:mt-0'>
          <Accordion
            className='space-y-2'
            defaultValue={['shared-with', 'comments']}
            type='multiple'>
            <SidebarPanel
              count={sharedCount}
              icon={<Users className='size-4' />}
              title={t`Shared with`}
              value='shared-with'>
              <SharedWithList members={members} />
            </SidebarPanel>

            <SidebarPanel
              count={0}
              icon={<MessageSquare className='size-4' />}
              title={t`Comments`}
              value='comments'>
              <EmptyPanelText>{t`No comments yet.`}</EmptyPanelText>
            </SidebarPanel>
          </Accordion>
        </div>
      </ScrollArea>
      <div className='flex gap-2 border-t border-zinc-800 p-2'>
        <Input
          className='h-9 border-zinc-700 bg-zinc-800/80 text-sm text-zinc-300'
          disabled={!selectedCell}
          placeholder={t`Select a cell first...`}
        />
        <Button
          aria-label={t`Send comment`}
          className='size-9 bg-emerald-600 text-emerald-950 hover:bg-emerald-500'
          disabled={!selectedCell}
          size='icon'>
          <Send className='size-4' />
        </Button>
      </div>
    </div>
  );
}

export function UserSideBar(
  props: Omit<
    React.ComponentProps<typeof EditorSidebarContent>,
    'className' | 'scrollAreaClassName'
  >
) {
  const { t } = useLingui();

  return (
    <EditorSidePanel
      side='left'
      storageKey='map_editor_left_user_panel_open'
      title={t`Details`}
      widthClassName='w-64'>
      <EditorSidebarContent
        className='h-full'
        scrollAreaClassName='h-[calc(100svh-96px)]'
        {...props}
      />
    </EditorSidePanel>
  );
}
