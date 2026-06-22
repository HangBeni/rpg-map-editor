import { Trans, useLingui } from '@lingui/react/macro';
import { MessageSquare, Send, Users } from 'lucide-react';

import { Accordion } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/utils';
import type { ParsedCell } from '@/utils/editor-types';

import { EditorSidePanel, SidebarPanel } from './editor-sidebar';
import { EmptyPanelText } from './empty-panel-text';

export function EditorSidebarContent({
  className,
  scrollAreaClassName,
  selectedCell,
}: {
  className?: string;
  scrollAreaClassName?: string;
  selectedCell: ParsedCell | null;
}) {
  const { t } = useLingui();

  return (
    <div className={cn('flex min-h-0 flex-1 flex-col', className)}>
      <ScrollArea className={cn('min-h-0 flex-1', scrollAreaClassName)}>
        <div className='mt-7 space-y-2 p-2 sm:mt-0'>
          <Accordion
            className='space-y-2'
            defaultValue={['shared-with', 'comments']}
            type='multiple'>
            <SidebarPanel
              count={0}
              icon={<Users className='size-4' />}
              title={<Trans>Shared with</Trans>}
              value='shared-with'>
              <EmptyPanelText>
                <Trans>No shared users yet.</Trans>
              </EmptyPanelText>
            </SidebarPanel>

            <SidebarPanel
              count={0}
              icon={<MessageSquare className='size-4' />}
              title={<Trans>Comments</Trans>}
              value='comments'>
              <EmptyPanelText>
                <Trans>No comments yet.</Trans>
              </EmptyPanelText>
            </SidebarPanel>
          </Accordion>
        </div>
      </ScrollArea>
      <div className='flex gap-2 border-zinc-800 border-t p-2'>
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
