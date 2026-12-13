import { useLingui } from '@lingui/react/macro';
import { Link } from '@tanstack/react-router';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Loader2, Plus, Swords, Trash2 } from 'lucide-react';
import { useRef, type CSSProperties, type ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  SidebarMenu,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import {
  getMovementLabel,
  getTokenTemplateLabel,
  type TokenTemplateMetadata,
} from '@/db/schemas/token-template/metadata/validation';
import type {
  TokenTemplateType,
  TokenTemplateWithAsset,
} from '@/db/schemas/token-template/validation';
import { cn } from '@/utils';
import { tokenTypeBadgeClasses } from '@/utils/token-sheet-styles';
import { iconPresets } from '@/utils/token-template';

export const TOKEN_TEMPLATE_RAIL_ROW_HEIGHT = 88;

export type TemplateRailListItem =
  | { type: 'new' }
  | { type: 'template'; template: TokenTemplateWithAsset };

function getVirtualRailItemStyle({
  size,
  start,
}: {
  size: number;
  start: number;
}): CSSProperties {
  return { height: size, transform: `translateY(${start}px)` };
}

export function VirtualRailList({
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  railItems,
  renderItem,
  showInitialLoadingRows,
}: {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
  railItems: TemplateRailListItem[];
  renderItem: (
    railItem: TemplateRailListItem,
    style?: CSSProperties
  ) => ReactNode;
  showInitialLoadingRows: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: showInitialLoadingRows
      ? 3
      : railItems.length + (hasNextPage ? 1 : 0),
    estimateSize: () => TOKEN_TEMPLATE_RAIL_ROW_HEIGHT,
    getScrollElement: () => scrollRef.current,
    overscan: 5,
  });
  return (
    <div className='h-full overflow-y-auto pr-1' ref={scrollRef}>
      <SidebarMenu
        className='relative block'
        style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((virtualItem) => {
          const style = getVirtualRailItemStyle(virtualItem);
          if (showInitialLoadingRows)
            return (
              <TemplateRailLoadingItem key={virtualItem.key} style={style} />
            );
          const railItem = railItems[virtualItem.index];
          if (!railItem)
            return (
              <TemplateRailLoadMoreItem
                disabled={isFetchingNextPage}
                key={virtualItem.key}
                loading={isFetchingNextPage}
                onLoadMore={onLoadMore}
                style={style}
              />
            );
          return renderItem(railItem, style);
        })}
      </SidebarMenu>
    </div>
  );
}

export function TemplateRailLoadMoreItem({
  disabled,
  loading,
  onLoadMore,
  style,
}: {
  disabled: boolean;
  loading: boolean;
  onLoadMore: () => void;
  style?: CSSProperties;
}) {
  const { t } = useLingui();
  return (
    <SidebarMenuItem
      className={cn(
        'flex w-full items-center pb-2',
        style && 'absolute top-0 left-0'
      )}
      style={style}>
      <Button
        className='h-12 w-full'
        disabled={disabled}
        onClick={onLoadMore}
        type='button'
        variant='outline'
        loading={loading}>
        {t`Load more`}
      </Button>
    </SidebarMenuItem>
  );
}

export function TemplateRailLoadingItem({ style }: { style?: CSSProperties }) {
  return (
    <SidebarMenuItem
      className={cn('w-full pb-2', style && 'absolute top-0 left-0')}
      style={style}>
      <div className='flex h-full items-center gap-3 rounded-lg border p-3'>
        <div className='flex size-9 shrink-0 items-center justify-center rounded-md border'>
          <Loader2 className='size-4 animate-spin' />
        </div>
        <div className='min-w-0 flex-1 space-y-2'>
          <div className='h-3 w-2/3 rounded-full bg-muted' />
          <div className='h-2.5 w-5/6 rounded-full bg-muted' />
          <div className='h-4 w-16 rounded-full bg-muted' />
        </div>
      </div>
    </SidebarMenuItem>
  );
}

function useCloseTokenSidebar() {
  const { setOpenMobile } = useSidebar();
  return () => setOpenMobile(false);
}

export function NewTemplateLink() {
  const { t } = useLingui();
  const closeSidebar = useCloseTokenSidebar();
  return (
    <Link
      className={cn(
        buttonVariants({ size: 'sm' }),
        'bg-primary text-primary-foreground hover:bg-primary/90'
      )}
      params={{ id: '_new' }}
      to='/token/$id'
      onClick={closeSidebar}>
      <Plus className='size-4' />
      {t`New`}
    </Link>
  );
}

export function TemplateRailItem({
  active,
  description,
  name,
  stepCount,
  movementUnit,
  to,
  type,
  onDelete,
  iconAssetUrl,
  style,
}: {
  active: boolean;
  description: string;
  name: string;
  stepCount: number | undefined | null;
  movementUnit?: TokenTemplateMetadata['movementUnit'];
  to: string;
  type: TokenTemplateType;
  onDelete?: ({ id }: { id: string }) => void;
  iconAssetUrl?: string;
  style?: CSSProperties;
}) {
  const { t } = useLingui();
  const closeSidebar = useCloseTokenSidebar();
  const isPresetIcon =
    iconAssetUrl && iconPresets.find((item) => item.id === iconAssetUrl);
  return (
    <SidebarMenuItem
      className={cn('w-full pb-2', style && 'absolute top-0 left-0')}
      style={style}>
      {onDelete && (
        <Button
          variant='ghost'
          type='button'
          className='absolute top-2 right-1 size-8'
          aria-label={t`Delete ${name}`}
          title={t`Delete ${name}`}
          onClick={() => onDelete({ id: to })}>
          <Trash2 className='text-destructive' />
        </Button>
      )}
      <Link
        className={cn(
          'pxl-token-template flex h-full w-full items-start overflow-y-scroll rounded-sm border border-transparent p-3 pr-10 text-left text-sm ring-sidebar-ring outline-hidden hover:bg-accent focus-visible:ring-2',
          active && 'border-l-2 border-border border-l-foreground bg-background'
        )}
        data-token-type={type}
        aria-current={active ? 'page' : undefined}
        params={{ id: to }}
        to='/token/$id'
        onClick={closeSidebar}>
        <div className='flex w-full items-start gap-3'>
          <div className='flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border'>
            {isPresetIcon ? (
              isPresetIcon.value
            ) : iconAssetUrl ? (
              <img
                alt=''
                className='size-full object-cover'
                src={iconAssetUrl}
              />
            ) : (
              <Swords className='size-4' />
            )}
          </div>
          <div className='min-w-0 flex-1'>
            <p className='truncate font-medium'>{name}</p>
            <p className='truncate text-[11px]'>{description}</p>
            <div className='mt-2 flex items-center gap-2'>
              <Badge
                className={cn('text-[8px]', tokenTypeBadgeClasses)}
                data-token-type={type}
                variant='outline'>
                {getTokenTemplateLabel(type)}
              </Badge>
              {stepCount != null && (
                <span className='text-[9px]'>
                  {getMovementLabel(movementUnit)}: {stepCount}
                </span>
              )}
            </div>
          </div>
        </div>
      </Link>
    </SidebarMenuItem>
  );
}
