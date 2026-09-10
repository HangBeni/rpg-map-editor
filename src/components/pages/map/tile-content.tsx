import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { Layers, Search } from 'lucide-react';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/utils';
import type { TileCategoryGroup, TileOption } from '@/utils/editor-types';

import { EmptyPanelText } from './empty-panel-text';

function categoryLabel(category: string) {
  const normalized = category.toLowerCase();
  switch (normalized) {
    case 'terrain':
      return t`Terrain`;
    case 'structures':
      return t`Structures`;
    case 'nature':
      return t`Nature`;
    case 'roads':
      return t`Roads`;
    case 'water':
      return t`Water`;
    case 'decor':
      return t`Decor`;
    case 'tokens':
      return t`Tokens`;
    case 'uncategorized':
      return t`Uncategorized`;
    default:
      return category;
  }
}

function TileCategory({
  category,
  options,
}: {
  category: string;
  options: TileOption[];
}) {
  return (
    <AccordionItem
      className='overflow-hidden rounded-md border border-zinc-800 bg-zinc-950/30'
      value={category}>
      <AccordionTrigger className='h-8 items-center bg-zinc-800/70 px-3 py-0 text-xs font-bold tracking-wide text-zinc-300 uppercase hover:no-underline [&>svg]:text-zinc-500'>
        <span>{categoryLabel(category)}</span>
        <span className='ml-auto flex items-center gap-2'>
          <Badge
            variant='secondary'
            className='bg-zinc-700 px-1.5 text-[10px] text-zinc-300'>
            {options.length}
          </Badge>
        </span>
      </AccordionTrigger>
      <AccordionContent className='p-1 pb-1'>
        <div className='grid grid-cols-3 gap-1'>
          {options.map((option) => (
            <button
              className='flex h-22 flex-col items-center justify-center gap-2 rounded-md border border-zinc-800 bg-zinc-900/70 text-zinc-400 transition-colors hover:border-emerald-500/70'
              key={option.id}
              type='button'>
              <span
                className='size-8 rounded-sm border border-white/10'
                style={{ backgroundColor: option.color }}
              />
              <span className='max-w-full truncate px-1 text-[10px]'>
                {option.label}
              </span>
            </button>
          ))}
        </div>
      </AccordionContent>
    </AccordionItem>
  );
}

export function TileLibraryContent({
  categories,
  className,
  search,
  setSearch,
  scrollAreaClassName,
  tileCount,
}: {
  categories: TileCategoryGroup[];
  className?: string;
  search: string;
  setSearch: (value: string) => void;
  scrollAreaClassName?: string;
  tileCount: number;
}) {
  const { t } = useLingui();

  return (
    <div className={cn('flex min-h-0 flex-1 flex-col', className)}>
      <div className='space-y-2 border-b border-zinc-800 p-3'>
        <div className='flex w-10/12 items-center justify-between'>
          <div className='flex items-center gap-2 text-sm font-semibold'>
            <Layers className='size-4 text-emerald-400' />
            {t`Tile Library`}
          </div>
          <Badge
            variant='secondary'
            className='bg-zinc-800 text-[10px] text-zinc-300'>
            {tileCount}
          </Badge>
        </div>
        <div className='relative'>
          <Search className='absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-500' />
          <Input
            className='h-9 border-zinc-700 bg-zinc-800/80 pl-9 text-zinc-300'
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t`Search tiles...`}
            value={search}
          />
        </div>
      </div>

      <ScrollArea className={cn('min-h-0 flex-1', scrollAreaClassName)}>
        <div className='space-y-2 p-3'>
          {categories.length === 0 ? (
            <EmptyPanelText>
              {t`No tiles found in this map yet.`}
            </EmptyPanelText>
          ) : (
            <Accordion
              className='space-y-2'
              defaultValue={categories.map(({ category }) => category)}
              key={categories.map(({ category }) => category).join('|')}
              type='multiple'>
              {categories.map(({ category, options }) => (
                <TileCategory
                  category={category}
                  key={category}
                  options={options}
                />
              ))}
            </Accordion>
          )}
        </div>
      </ScrollArea>

      <div className='border-t border-zinc-800 p-3 text-[11px] leading-4 text-zinc-500'>
        {t`Drag tiles onto the canvas, or click to select and inspect.`}
      </div>
    </div>
  );
}
