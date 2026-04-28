import { Trans, useLingui } from '@lingui/react/macro';
import { Send, Users } from 'lucide-react';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/utils';
import type { ParsedCell } from '@/utils/editor-types';

import { EmptyPanelText } from './empty-panel-text';

function Stat({
  label,
  value,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
}) {
  return (
    <div>
      <p className='text-[10px] text-zinc-600 uppercase tracking-wide'>
        {label}
      </p>
      <p className='mt-1 font-semibold text-zinc-300'>{value}</p>
    </div>
  );
}

function MessageIcon() {
  return (
    <svg aria-hidden='true' className='size-4' fill='none' viewBox='0 0 16 16'>
      <path
        d='M3 3.5h10v7H6.5L3 13.5v-10Z'
        stroke='currentColor'
        strokeLinejoin='round'
      />
    </svg>
  );
}

function SidebarPanel({
  children,
  count,
  icon,
  title,
  value,
}: {
  children: React.ReactNode;
  count: number;
  icon: React.ReactNode;
  title: React.ReactNode;
  value: string;
}) {
  return (
    <AccordionItem
      className='overflow-hidden rounded-md border border-zinc-800 bg-zinc-950/30'
      value={value}>
      <AccordionTrigger className='h-8 items-center bg-zinc-800/70 px-3 py-0 font-bold text-xs text-zinc-300 uppercase tracking-wide hover:no-underline [&>svg]:text-zinc-500'>
        <span className='flex items-center gap-2'>
          {icon}
          {title}
        </span>
        <span className='ml-auto flex items-center gap-2'>
          <Badge
            variant='secondary'
            className='bg-zinc-700 px-1.5 text-[10px] text-zinc-300'>
            {count}
          </Badge>
        </span>
      </AccordionTrigger>
      <AccordionContent className='p-3 pb-3'>{children}</AccordionContent>
    </AccordionItem>
  );
}

export function EditorSidebarContent({
  chunkCount,
  className,
  layerCount,
  mapHeight,
  mapWidth,
  scrollAreaClassName,
  selectedCell,
  tileCount,
}: {
  chunkCount: number;
  className?: string;
  layerCount: number;
  mapHeight: number;
  mapWidth: number;
  scrollAreaClassName?: string;
  selectedCell: ParsedCell | null;
  tileCount: number;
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
              icon={<MessageIcon />}
              title={<Trans>Comments</Trans>}
              value='comments'>
              <EmptyPanelText>
                <Trans>No comments yet.</Trans>
              </EmptyPanelText>
            </SidebarPanel>
          </Accordion>

          <div className='rounded-md border border-zinc-800 bg-zinc-950/40 p-3 text-xs text-zinc-500'>
            <div className='grid grid-cols-2 gap-2'>
              <Stat
                label={<Trans>Size</Trans>}
                value={`${mapWidth}x${mapHeight}`}
              />
              <Stat label={<Trans>Chunks</Trans>} value={chunkCount} />
              <Stat label={<Trans>Layers</Trans>} value={layerCount} />
              <Stat label={<Trans>Tiles</Trans>} value={tileCount} />
            </div>
          </div>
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

export function EditorSidebar(
  props: Omit<
    React.ComponentProps<typeof EditorSidebarContent>,
    'className' | 'scrollAreaClassName'
  >
) {
  return (
    <aside className='hidden w-64 shrink-0 flex-col border-zinc-800 border-r bg-[#111418] lg:flex'>
      <EditorSidebarContent
        className='h-full'
        scrollAreaClassName='h-[calc(100svh-96px)]'
        {...props}
      />
    </aside>
  );
}
