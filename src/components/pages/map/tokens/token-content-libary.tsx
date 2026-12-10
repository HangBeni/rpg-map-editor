import { useDraggable } from '@dnd-kit/core';
import { useLingui } from '@lingui/react/macro';
import { FileQuestion } from 'lucide-react';
import { useMemo } from 'react';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { getTokenTemplateLabel } from '@/db/schemas/token-template/metadata/validation';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';
import { cn } from '@/utils';
import { getTokenTemplateDragId } from '@/utils/map-dnd';
import { getTokenGridSize } from '@/utils/token-instance';
import {
  tokenTypeBadgeClasses,
  tokenTypeHoverBorderClasses,
  tokenTypeSelectedClasses,
} from '@/utils/token-sheet-styles';
import { iconPresets } from '@/utils/token-template';

import { EmptyPanelText } from '../shared/empty-panel-text';

function TokenTemplateCard({
  canPlaceToken,
  category,
  onSelect,
  template,
}: {
  canPlaceToken: boolean;
  category: string;
  onSelect?: (templateId: string) => void;
  template: TokenTemplateWithAsset;
}) {
  const { attributes, isDragging, listeners, setNodeRef } = useDraggable({
    disabled: !canPlaceToken,
    id: getTokenTemplateDragId(template.id),
    data: {
      kind: 'token-template',
      templateId: template.id,
      name: template.name,
      tokenType: category,
      gridSize: getTokenGridSize(template.metadata),
    },
  });
  const preset = iconPresets.find(
    (preset) => preset.id === template.metadata.iconPreset
  );
  return (
    <button
      {...attributes}
      {...listeners}
      data-token-type={category}
      className={cn(
        'flex h-16 min-w-0 touch-none items-center gap-2 rounded-md border px-2 text-left transition-colors',
        canPlaceToken
          ? 'cursor-grab active:cursor-grabbing'
          : 'cursor-not-allowed opacity-60',
        tokenTypeHoverBorderClasses,
        isDragging && 'opacity-50 ring-2 ring-sky-400/60'
      )}
      disabled={!canPlaceToken}
      onClick={() => onSelect?.(template.id)}
      ref={setNodeRef}
      type='button'>
      <span
        aria-hidden='true'
        data-token-type={category}
        className={cn(
          'flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-popover text-lg font-bold uppercase',
          tokenTypeSelectedClasses
        )}>
        {template.iconAsset?.url ? (
          <img
            src={template.iconAsset.url}
            alt=''
            draggable={false}
            loading='lazy'
            className='size-full object-contain'
          />
        ) : (
          (preset?.value ?? (template.name.trim().slice(0, 1) || '?'))
        )}
      </span>
      <span className='min-w-0 flex-1'>
        <span className='block truncate text-xs font-medium'>
          {template.name}
        </span>
        {template.description && (
          <span className='mt-1 line-clamp-1 text-xs text-muted-foreground'>
            {template.description}
          </span>
        )}
      </span>
    </button>
  );
}
function getTokenTemplateCategory(template: TokenTemplateWithAsset) {
  return template.metadata.type || 'Uncategorized';
}
function getTokenTemplateGroups(templates: TokenTemplateWithAsset[]) {
  const groups = new Map<
    string,
    {
      category: string;
      count: number;
      templates: TokenTemplateWithAsset[];
    }
  >();
  for (const template of templates) {
    const category = getTokenTemplateCategory(template);
    const group = groups.get(category);
    if (group) {
      group.count += 1;
      group.templates.push(template);
      continue;
    }
    groups.set(category, {
      category,
      count: 1,
      templates: [template],
    });
  }
  return Array.from(groups.values()).sort((first, second) =>
    first.category.localeCompare(second.category)
  );
}
export default function TokenContentLibary({
  canPlaceToken,
  hasNextPage,
  isError,
  isFetching,
  isLoading,
  onLoadMore,
  onRetry,
  onSelectTemplate,
  templates,
}: {
  canPlaceToken: boolean;
  hasNextPage: boolean;
  isError: boolean;
  isFetching: boolean;
  isLoading: boolean;
  onLoadMore: () => void;
  onRetry: () => void;
  onSelectTemplate?: (templateId: string) => void;
  templates: TokenTemplateWithAsset[];
}) {
  const { t } = useLingui();
  const categoryGroups = useMemo(
    () => getTokenTemplateGroups(templates),
    [templates]
  );
  return (
    <div
      className='flex min-h-0 flex-1 flex-col transition-colors data-[token-drag-cancel-active=true]:bg-rose-950/20 data-[token-drag-cancel-active=true]:outline data-[token-drag-cancel-active=true]:outline-rose-400/60'
      data-token-drag-cancel-zone='true'>
      <div className='border-b p-3'>
        <div className='flex items-center gap-2 text-sm font-semibold'>
          <FileQuestion className='size-4 text-primary' />
          {t`Tokens`}
        </div>
      </div>
      <ScrollArea className='min-h-0 flex-1'>
        <div className='space-y-2 p-3'>
          {isLoading ? (
            <div role='status'>
              <EmptyPanelText>{t`Loading…`}</EmptyPanelText>
            </div>
          ) : !isError && categoryGroups.length === 0 ? (
            <EmptyPanelText>{t`No tokens found.`}</EmptyPanelText>
          ) : null}
          {categoryGroups.length > 0 && (
            <Accordion className='space-y-2' type='multiple'>
              {categoryGroups.map((item) => (
                <AccordionItem
                  className='rounded-md border!'
                  key={item.category}
                  value={item.category}>
                  <AccordionTrigger className='h-8 items-center px-3 text-xs font-bold tracking-wide uppercase hover:no-underline'>
                    <span>{getTokenTemplateLabel(item.category)}</span>
                    <Badge
                      data-token-type={item.category}
                      className={cn(
                        'ml-auto px-1.5 text-[10px]',
                        tokenTypeBadgeClasses
                      )}
                      variant='secondary'>
                      {item.count}
                    </Badge>
                  </AccordionTrigger>
                  <AccordionContent className='p-1'>
                    <div className='grid grid-cols-2 gap-1'>
                      {item.templates.map((template) => (
                        <TokenTemplateCard
                          canPlaceToken={canPlaceToken}
                          category={item.category}
                          key={template.id}
                          onSelect={onSelectTemplate}
                          template={template}
                        />
                      ))}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          )}
          {isError ? (
            <div role='alert' className='space-y-2 text-sm text-destructive'>
              <p>{t`Token library could not be loaded.`}</p>
              <Button
                type='button'
                variant='outline'
                disabled={isFetching}
                onClick={onRetry}>
                {t`Retry`}
              </Button>
            </div>
          ) : (
            hasNextPage && (
              <Button
                className='w-full'
                type='button'
                variant='outline'
                disabled={isFetching}
                onClick={onLoadMore}>
                {isFetching ? t`Loading…` : t`Load more`}
              </Button>
            )
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
