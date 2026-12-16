import { useLingui } from '@lingui/react/macro';
import { Link } from '@tanstack/react-router';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Footprints, Loader2, Plus, Swords, Trash2 } from 'lucide-react';
import { useRef, type CSSProperties, type ReactNode } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import {
  SidebarMenu,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import {
  getMovementLabel,
  normalizeTokenTemplateMetadata,
  getTokenTemplateLabel,
  type TokenTemplateMetadata,
} from '@/db/schemas/token-template/metadata/validation';
import type {
  TokenTemplateType,
  TokenTemplateWithAsset,
} from '@/db/schemas/token-template/validation';
import { cn } from '@/utils';
import { iconPresets } from '@/utils/token-template';

export const TOKEN_TEMPLATE_RAIL_ROW_HEIGHT = 86;

export function TemplateRailList({
  activeId,
  userId,
  templates,
  loading,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  onDelete,
}: {
  activeId: string;
  userId?: string;
  templates: TokenTemplateWithAsset[];
  loading: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
  onDelete: (template: { id: string; name: string }) => void;
}) {
  const { t } = useLingui();
  const { isMobile } = useSidebar();
  const isNew = activeId === '_new';
  const showSkeletons = loading && !templates.length && !isNew;
  const count = showSkeletons
    ? 3
    : templates.length + Number(isNew) + Number(hasNextPage);

  function renderRow(index: number, style?: CSSProperties) {
    if (showSkeletons)
      return <TemplateRailLoadingItem key={index} style={style} />;
    if (isNew && index === 0) {
      return (
        <TemplateRailItem
          active
          description={t`Unsaved sheet`}
          key='_new'
          name={t`New Template`}
          stepCount={null}
          style={style}
          to='_new'
          type='character'
        />
      );
    }
    const template = templates[isNew ? index - 1 : index];
    if (!template) {
      return (
        <TemplateRailLoadMoreItem
          key='load-more'
          loading={isFetchingNextPage}
          onLoadMore={onLoadMore}
          style={style}
        />
      );
    }
    const { id, name, description, iconAsset, createdBy } = template;
    const metadata = normalizeTokenTemplateMetadata(template.metadata);
    return (
      <TemplateRailItem
        active={activeId === id}
        description={description ?? ''}
        iconAssetUrl={iconAsset?.url ?? metadata.iconPreset}
        key={id}
        name={name}
        stepCount={metadata.stepCount}
        movementUnit={metadata.movementUnit}
        style={style}
        to={id}
        type={metadata.type}
        onDelete={
          createdBy === userId ? () => onDelete({ id, name }) : undefined
        }
      />
    );
  }

  if (!isMobile) return <VirtualRailList count={count} renderRow={renderRow} />;
  return (
    <div className='h-full overflow-y-auto pr-1'>
      <SidebarMenu className='gap-1'>
        {Array.from({ length: count }, (_, index) => renderRow(index))}
      </SidebarMenu>
    </div>
  );
}

function VirtualRailList({
  count,
  renderRow,
}: {
  count: number;
  renderRow: (index: number, style?: CSSProperties) => ReactNode;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count,
    estimateSize: () => TOKEN_TEMPLATE_RAIL_ROW_HEIGHT,
    getScrollElement: () => scrollRef.current,
    overscan: 5,
  });
  return (
    <div className='h-full overflow-y-auto pr-1' ref={scrollRef}>
      <SidebarMenu
        className='relative block'
        style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer
          .getVirtualItems()
          .map(({ index, size, start }) =>
            renderRow(index, {
              height: size,
              transform: `translateY(${start}px)`,
            })
          )}
      </SidebarMenu>
    </div>
  );
}

function TemplateRailLoadMoreItem({
  loading,
  onLoadMore,
  style,
}: {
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
        disabled={loading}
        onClick={onLoadMore}
        type='button'
        variant='outline'
        loading={loading}>
        {t`Load more`}
      </Button>
    </SidebarMenuItem>
  );
}

function TemplateRailLoadingItem({ style }: { style?: CSSProperties }) {
  return (
    <SidebarMenuItem
      className={cn('w-full min-w-0 pb-1', style && 'absolute top-0 left-0')}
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

function TemplateRailItem({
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
  onDelete?: () => void;
  iconAssetUrl?: string;
  style?: CSSProperties;
}) {
  const { t } = useLingui();
  const closeSidebar = useCloseTokenSidebar();
  const isPresetIcon =
    iconAssetUrl && iconPresets.find((item) => item.id === iconAssetUrl);
  return (
    <SidebarMenuItem
      className={cn('w-full min-w-0 pb-1', style && 'absolute top-0 left-0')}
      style={style}>
      {onDelete && (
        <Button
          variant='ghost'
          type='button'
          className='sheet-delete absolute top-1/2 right-0.5 z-10 size-9 -translate-y-1/2 text-muted-foreground hover:text-destructive'
          aria-label={t`Delete ${name}`}
          title={t`Delete ${name}`}
          onClick={onDelete}>
          <Trash2 className='size-4' />
        </Button>
      )}
      <Link
        className={cn(
          'pxl-token-template sheet-link flex h-full min-h-20 w-full items-center px-2 text-left text-sm focus-visible:-outline-offset-2',
          onDelete && 'pr-10'
        )}
        title={name}
        data-token-type={type}
        aria-current={active ? 'page' : undefined}
        params={{ id: to }}
        to='/token/$id'
        onClick={closeSidebar}>
        <div className='flex min-w-0 flex-1 items-center gap-2.5'>
          <div className='flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-background text-xl'>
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
            <p className='truncate font-semibold'>{name}</p>
            {description && (
              <p className='truncate text-xs text-muted-foreground'>
                {description}
              </p>
            )}
            <div className='mt-1 flex min-w-0 items-center gap-2 text-xs'>
              <span className='truncate font-semibold text-(--type-ink)'>
                {getTokenTemplateLabel(type)}
              </span>
              {stepCount != null && (
                <span
                  title={getMovementLabel(movementUnit)}
                  className='shrink-0 text-muted-foreground tabular-nums'>
                  <Footprints
                    className='mr-1 inline size-3'
                    aria-hidden='true'
                  />
                  <span className='sr-only'>
                    {getMovementLabel(movementUnit)}{' '}
                  </span>
                  {stepCount}
                  {movementUnit && ` ${movementUnit}`}
                </span>
              )}
            </div>
          </div>
        </div>
      </Link>
    </SidebarMenuItem>
  );
}
