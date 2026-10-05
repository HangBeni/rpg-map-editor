import { useLingui } from '@lingui/react/macro';
import {
  useInfiniteQuery,
  useMutation,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Loader2, Plus, Swords, Trash2, TriangleAlert } from 'lucide-react';
import {
  type CSSProperties,
  type ReactNode,
  useMemo,
  useRef,
  useState,
} from 'react';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
import TagFilter from '@/components/pages/token-template/tag-filter';
import TokenSheet from '@/components/pages/token-template/token-sheet';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from '@/components/ui/sidebar';
import { normalizeTokenTemplateMetadata } from '@/db/schemas/token-template/metadata/validation';
import type {
  TokenTemplateType,
  TokenTemplateWithAsset,
} from '@/db/schemas/token-template/validation';
import { useDebounce } from '@/hooks/use-debounce';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/utils';
import type { TokenTableSortColumn } from '@/utils/schemas/browsing';
import { tokenTypeBadgeClasses } from '@/utils/token-sheet-styles';
import { iconPresets } from '@/utils/token-template';
import { tokenTemplateListInfiniteQueryConfig } from '@/utils/trpc';

const tokenTemplateRailQueryInput = {
  limit: 10,
  sorting: [
    {
      id: 'name' as TokenTableSortColumn,
      desc: true,
    },
  ],
};
const TOKEN_TEMPLATE_RAIL_ROW_HEIGHT = 88;
type TemplateRailListItem =
  | {
      type: 'new';
    }
  | {
      type: 'template';
      template: TokenTemplateWithAsset;
    };
export const Route = createFileRoute('/_protected/token/$id')({
  loader: async ({ context: { queryClient, trpc }, params: { id } }) => {
    if (id === '_new') {
      return {
        id,
        newToken: true,
      };
    }
    const token = await queryClient.query(
      trpc.tokenTemplate.getById.queryOptions({
        id,
      })
    );
    if (!token) {
      throw notFound();
    }
    return {
      id,
      newToken: false,
    };
  },
  component: RouteComponent,
});
function RouteComponent() {
  const { id, newToken } = Route.useLoaderData();
  if (newToken) {
    return <TokenEditorShell activeId={id} isNew />;
  }
  return <ExistingTokenEditor activeId={id} />;
}
function ExistingTokenEditor({ activeId }: { activeId: string }) {
  const { trpc } = Route.useRouteContext();
  const { data: token } = useSuspenseQuery(
    trpc.tokenTemplate.getById.queryOptions({
      id: activeId,
    })
  );
  return <TokenEditorShell activeId={activeId} tokenTemplate={token} />;
}
function TokenEditorShell({
  activeId,
  isNew = false,
  tokenTemplate,
}: {
  activeId: string;
  isNew?: boolean;
  tokenTemplate?: TokenTemplateWithAsset;
}) {
  const { t } = useLingui();
  const navigate = Route.useNavigate();
  const { trpc, queryClient } = Route.useRouteContext();
  const [search, setSearch] = useState<string | undefined>(undefined);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [pendingDeletionId, setPendingDeletionId] = useState<string | null>(
    null
  );
  const isMobile = useIsMobile();
  const debouncedSearch = useDebounce(search, 300);
  const queryInput = useMemo(
    () => ({
      ...tokenTemplateRailQueryInput,
      search: debouncedSearch,
      tags: selectedTags,
    }),
    [debouncedSearch, selectedTags]
  );
  const {
    data,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
  } = useInfiniteQuery(
    trpc.tokenTemplate.list.infiniteQueryOptions(
      queryInput,
      tokenTemplateListInfiniteQueryConfig
    )
  );
  const navigateAfterDelete = async (deletedId: string) => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: trpc.tokenTemplate.list.queryKey(),
      }),
      queryClient.invalidateQueries({
        queryKey: trpc.tokenTemplate.getById.queryKey(),
      }),
    ]);
    const refreshedTemplates = await queryClient.query(
      trpc.tokenTemplate.list.queryOptions(tokenTemplateRailQueryInput)
    );
    const nextTemplate = refreshedTemplates.data[0];
    if (nextTemplate) {
      await navigate({
        to: '/token/$id',
        params: {
          id: nextTemplate.id,
        },
        ignoreBlocker: deletedId === activeId,
      });
      return;
    }
    await navigate({
      to: '/dashboard',
      ignoreBlocker: deletedId === activeId,
    });
  };
  const { mutate: deleteTemplate } = useMutation(
    trpc.tokenTemplate.delete.mutationOptions({
      onSuccess: async (deleted) => {
        if (!deleted) {
          toast.error('Failed to delete template');
          return;
        }
        await navigateAfterDelete(deleted.id);
        toast.success('Template deleted');
      },
      onError: (error) => {
        if (Error.isError(error)) {
          toast.error('Failed to delete template');
        }
      },
    })
  );
  const templates = useMemo(
    () => data?.pages.flatMap((page) => page.data) ?? [],
    [data]
  );
  const tagOptions = useMemo(() => {
    const tags = new Set([
      ...(data?.pages[0]?.meta.tags ?? []),
      ...selectedTags,
    ]);
    return Array.from(tags)
      .sort((firstTag, secondTag) => firstTag.localeCompare(secondTag))
      .map((tag) => ({
        label: tag,
        value: tag,
      }));
  }, [data, selectedTags]);
  const railItems = useMemo<TemplateRailListItem[]>(() => {
    const templateItems = templates.map((template) => ({
      type: 'template' as const,
      template,
    }));
    return isNew
      ? [
          {
            type: 'new',
          },
          ...templateItems,
        ]
      : templateItems;
  }, [isNew, templates]);
  const showInitialLoadingRows = isLoading && templates.length === 0 && !isNew;
  const renderRailItem = (
    railItem: TemplateRailListItem,
    style?: CSSProperties
  ) => {
    if (railItem.type === 'new') {
      return (
        <TemplateRailItem
          active
          description={t`Unsaved sheet`}
          iconAssetUrl={undefined}
          key='_new'
          name={t`New Template`}
          stepCount={null}
          style={style}
          to='_new'
          type='character'
        />
      );
    }
    const { template } = railItem;
    const metadata = normalizeTokenTemplateMetadata(template.metadata);
    return (
      <TemplateRailItem
        active={activeId === template.id}
        description={template.description ?? ''}
        iconAssetUrl={template.iconAsset?.url ?? metadata.iconPreset}
        key={template.id}
        name={template.name}
        stepCount={metadata.stepCount}
        style={style}
        to={template.id}
        type={metadata.type}
        onDelete={({ id }) => {
          if (id === activeId) {
            setPendingDeletionId(id);
          } else {
            deleteTemplate({ id });
          }
        }}
      />
    );
  };
  return (
    <SidebarProvider defaultOpen className='min-h-[calc(100svh-3.5rem)]'>
      <Sidebar
        collapsible='offcanvas'
        className='top-14 h-[calc(100svh-3.5rem)]'>
        <SidebarHeader className='border-b border-border py-4'>
          <SidebarMenu className='gap-3'>
            <SidebarMenuItem className='text-base font-semibold'>
              <div className='flex w-full items-center justify-between gap-3'>
                <div className='flex min-w-0 items-center gap-2'>
                  <div className='flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary'>
                    <Swords className='size-4' />
                  </div>
                  <div className='min-w-0'>
                    <p className='truncate'>{t`Sheets`}</p>
                    <p className='truncate text-[11px] font-normal'>
                      {t`Your template library`}
                    </p>
                  </div>
                </div>
                <NewTemplateLink />
              </div>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <Input
                onChange={(e) => setSearch(e.currentTarget.value)}
                placeholder={t`Search templates...`}
                value={search ?? ''}
                aria-label={t`Search templates...`}
              />
            </SidebarMenuItem>
            <TagFilter
              disabled={tagOptions.length === 0}
              onValueChange={setSelectedTags}
              options={tagOptions}
              value={selectedTags}
            />
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent className='overflow-hidden p-2'>
          <SidebarGroup className='min-h-0 flex-1 gap-2 p-0'>
            <SidebarGroupContent className='min-h-0 flex-1'>
              {error && templates.length === 0 ? (
                <div className='h-full overflow-y-auto pr-1'>
                  <div className='text-destructive-foreground flex h-24 flex-col items-center justify-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-center'>
                    <TriangleAlert className='size-4 text-destructive' />
                    <p className='text-xs'>{error.message}</p>
                  </div>
                </div>
              ) : isMobile ? (
                <div className='h-full overflow-y-auto pr-1'>
                  <SidebarMenu className='grid gap-2'>
                    {showInitialLoadingRows ? (
                      Array.from({
                        length: 3,
                      }).map((_, index) => (
                        <TemplateRailLoadingItem key={index} />
                      ))
                    ) : (
                      <>
                        {railItems.map((railItem) => renderRailItem(railItem))}
                        {hasNextPage ? (
                          <TemplateRailLoadMoreItem
                            disabled={isFetchingNextPage}
                            loading={isFetchingNextPage}
                            onLoadMore={async () => {
                              await fetchNextPage();
                            }}
                          />
                        ) : null}
                      </>
                    )}
                  </SidebarMenu>
                </div>
              ) : (
                <VirtualRailList
                  hasNextPage={hasNextPage}
                  isFetchingNextPage={isFetchingNextPage}
                  onLoadMore={async () => {
                    await fetchNextPage();
                  }}
                  railItems={railItems}
                  renderItem={renderRailItem}
                  showInitialLoadingRows={showInitialLoadingRows}
                />
              )}
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
      <SidebarInset className='min-w-0 bg-muted'>
        <TokenSheet
          key={activeId}
          tokenTemplate={isNew ? undefined : tokenTemplate}
        />
      </SidebarInset>
      <BlockerDialog
        open={!!pendingDeletionId}
        onCancel={() => setPendingDeletionId(null)}
        onProceed={() => {
          if (!pendingDeletionId) return;
          deleteTemplate({ id: pendingDeletionId });
          setPendingDeletionId(null);
        }}
      />
    </SidebarProvider>
  );
}
function getVirtualRailItemStyle({
  size,
  start,
}: {
  size: number;
  start: number;
}): CSSProperties {
  return {
    height: size,
    transform: `translateY(${start}px)`,
  };
}

function VirtualRailList({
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
        style={{
          height: virtualizer.getTotalSize(),
        }}>
        {virtualizer.getVirtualItems().map((virtualItem) => {
          const style = getVirtualRailItemStyle(virtualItem);
          if (showInitialLoadingRows) {
            return (
              <TemplateRailLoadingItem key={virtualItem.key} style={style} />
            );
          }
          const railItem = railItems[virtualItem.index];
          if (!railItem) {
            return (
              <TemplateRailLoadMoreItem
                disabled={isFetchingNextPage}
                key={virtualItem.key}
                loading={isFetchingNextPage}
                onLoadMore={onLoadMore}
                style={style}
              />
            );
          }
          return renderItem(railItem, style);
        })}
      </SidebarMenu>
    </div>
  );
}
function TemplateRailLoadMoreItem({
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
function TemplateRailLoadingItem({ style }: { style?: CSSProperties }) {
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
  return () => {
    setOpenMobile(false);
  };
}
function NewTemplateLink() {
  const { t } = useLingui();
  const closeSidebar = useCloseTokenSidebar();
  return (
    <Link
      className={cn(
        buttonVariants({
          size: 'sm',
        }),
        'bg-primary text-primary-foreground hover:bg-primary/90'
      )}
      params={{
        id: '_new',
      }}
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
          onClick={() =>
            onDelete({
              id: to,
            })
          }>
          <Trash2 className='text-destructive' />
        </Button>
      )}
      <Link
        className={cn(
          'flex h-full w-full items-start overflow-y-scroll rounded-sm border border-transparent p-3 pr-10 text-left text-sm ring-sidebar-ring outline-hidden hover:bg-accent focus-visible:ring-2',
          active && 'border-l-2 border-border border-l-foreground bg-background'
        )}
        params={{
          id: to,
        }}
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
                {
                  {
                    character: t`Character`,
                    npc: t`NPC`,
                    monster: t`Monster`,
                    neutral: t`Neutral`,
                  }[type]
                }
              </Badge>
              {stepCount != null && (
                <span className='text-[9px]'>
                  {t`Movement`}: {stepCount}
                </span>
              )}
            </div>
          </div>
        </div>
      </Link>
    </SidebarMenuItem>
  );
}
