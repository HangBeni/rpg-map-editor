import { Trans, useLingui } from '@lingui/react/macro';
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Loader2, Plus, Swords, Trash2, TriangleAlert } from 'lucide-react';
import { type CSSProperties, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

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
} from '@/components/ui/sidebar';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';
import { normalizeTokenTemplateMetadata } from '@/db/schemas/token-template/validation';
import { useDebounce } from '@/hooks/use-debounce';
import { cn } from '@/utils';
import type { TokenTableSortColumn } from '@/utils/schemas/browsing';
import { iconPresets } from '@/utils/token-template';
import { tokenTemplateListInfiniteQueryConfig } from '@/utils/trpc';

const tokenTemplateRailQueryInput = {
  limit: 10,
  sorting: [{ id: 'name' as TokenTableSortColumn, desc: true }],
};
const TOKEN_TEMPLATE_RAIL_ROW_HEIGHT = 96;

type TemplateRailListItem =
  | { type: 'new' }
  | { type: 'template'; template: TokenTemplateWithAsset };

export const Route = createFileRoute('/_protected/token/$id')({
  loader: async ({ context: { queryClient, trpc }, params: { id } }) => {
    if (id === '_new') {
      return { id, newToken: true };
    }

    const token = await queryClient.ensureQueryData(
      trpc.tokenTemplate.getById.queryOptions({ id })
    );

    if (!token) {
      throw notFound();
    }

    return { id, newToken: false };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { id, newToken } = Route.useLoaderData();
  const { trpc } = Route.useRouteContext();
  const { data: token } = useQuery(
    trpc.tokenTemplate.getById.queryOptions(
      { id },
      {
        enabled: !newToken,
      }
    )
  );
  if (newToken) {
    return <TokenEditorShell activeId={id} isNew />;
  }
  return <TokenEditorShell activeId={id} tokenTemplate={token} />;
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
  const templateRailRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState<string | undefined>(undefined);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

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

  const navigateAfterDelete = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: trpc.tokenTemplate.list.queryKey(),
      }),
      queryClient.invalidateQueries({
        queryKey: trpc.tokenTemplate.getById.queryKey(),
      }),
    ]);

    const refreshedTemplates = await queryClient.fetchQuery(
      trpc.tokenTemplate.list.queryOptions(tokenTemplateRailQueryInput)
    );
    const nextTemplate = refreshedTemplates.data[0];

    if (nextTemplate) {
      await navigate({
        to: '/token/$id',
        params: { id: nextTemplate.id },
      });
      return;
    }

    await navigate({ to: '/dashboard' });
  };

  const { mutate: deleteTemplate } = useMutation(
    trpc.tokenTemplate.delete.mutationOptions({
      onSuccess: async () => {
        await navigateAfterDelete();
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

    return isNew ? [{ type: 'new' }, ...templateItems] : templateItems;
  }, [isNew, templates]);

  const showInitialLoadingRows = isLoading && templates.length === 0 && !isNew;
  const virtualItemCount = showInitialLoadingRows
    ? 3
    : railItems.length + (hasNextPage ? 1 : 0);
  const railVirtualizer = useVirtualizer({
    count: virtualItemCount,
    getScrollElement: () => templateRailRef.current,
    estimateSize: () => TOKEN_TEMPLATE_RAIL_ROW_HEIGHT,
    overscan: 5,
  });
  const virtualItems = railVirtualizer.getVirtualItems();

  return (
    <SidebarProvider defaultOpen={false}>
      <Sidebar
        className='border-zinc-800 bg-zinc-950 text-zinc-100'
        collapsible='offcanvas'>
        <SidebarHeader className='border-zinc-800 border-b p-4'>
          <SidebarMenu>
            <SidebarMenuItem className='font-semibold text-base'>
              <div className='flex w-full items-center justify-between gap-3'>
                <div className='flex min-w-0 items-center gap-2'>
                  <div className='flex size-9 shrink-0 items-center justify-center rounded-md bg-orange-600/20 text-orange-300'>
                    <Swords className='size-4' />
                  </div>
                  <div className='min-w-0'>
                    <p className='truncate'>
                      <Trans>Token Creator</Trans>
                    </p>
                    <p className='truncate font-normal text-[11px] text-zinc-500'>
                      <Trans>Create and manage templates</Trans>
                    </p>
                  </div>
                </div>
                <Link
                  className={cn(
                    buttonVariants({ size: 'sm' }),
                    'bg-orange-600 text-white hover:bg-orange-500'
                  )}
                  params={{ id: '_new' }}
                  to='/token/$id'>
                  <Plus className='size-4' />
                  <Trans>New</Trans>
                </Link>
              </div>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <Input
                onChange={(e) => setSearch(e.currentTarget.value)}
                placeholder={t`Search templates...`}
                value={search}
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
        <SidebarContent className='overflow-hidden bg-zinc-950 p-2'>
          <SidebarGroup className='min-h-0 flex-1 gap-2 p-0'>
            <SidebarGroupContent className='min-h-0 flex-1'>
              <div
                className='h-full overflow-y-auto pr-1'
                ref={templateRailRef}>
                {error && templates.length === 0 ? (
                  <div className='flex h-24 flex-col items-center justify-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-center text-destructive-foreground'>
                    <TriangleAlert className='size-4 text-destructive' />
                    <p className='text-xs'>{error.message}</p>
                  </div>
                ) : (
                  <SidebarMenu
                    className='relative block'
                    style={{ height: railVirtualizer.getTotalSize() }}>
                    {virtualItems.map((virtualItem) => {
                      const style = getVirtualRailItemStyle(virtualItem);

                      if (showInitialLoadingRows) {
                        return (
                          <TemplateRailLoadingItem
                            key={virtualItem.key}
                            style={style}
                          />
                        );
                      }

                      const railItem = railItems[virtualItem.index];

                      if (!railItem) {
                        return (
                          <TemplateRailLoadMoreItem
                            disabled={isFetchingNextPage}
                            key={virtualItem.key}
                            loading={isFetchingNextPage}
                            onLoadMore={() => {
                              void fetchNextPage();
                            }}
                            style={style}
                          />
                        );
                      }

                      if (railItem.type === 'new') {
                        return (
                          <TemplateRailItem
                            active
                            description='Unsaved template'
                            iconAssetUrl={undefined}
                            key='_new'
                            name='New Template'
                            stepCount={6}
                            style={style}
                            to='_new'
                            type='character'
                          />
                        );
                      }

                      const { template } = railItem;
                      const metadata = normalizeTokenTemplateMetadata(
                        template.metadata
                      );

                      return (
                        <TemplateRailItem
                          active={activeId === template.id}
                          description={template.description ?? 'No description'}
                          iconAssetUrl={
                            template.iconAsset?.url ?? metadata.iconPreset
                          }
                          key={template.id}
                          name={template.name}
                          stepCount={metadata.stepCount}
                          style={style}
                          to={template.id}
                          type={metadata.type}
                          onDelete={deleteTemplate}
                        />
                      );
                    })}
                  </SidebarMenu>
                )}
              </div>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
      <SidebarInset className='bg-zinc-950'>
        <TokenSheet
          key={activeId}
          tokenTemplate={isNew ? undefined : tokenTemplate}
        />
      </SidebarInset>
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

function TemplateRailLoadMoreItem({
  disabled,
  loading,
  onLoadMore,
  style,
}: {
  disabled: boolean;
  loading: boolean;
  onLoadMore: () => void;
  style: CSSProperties;
}) {
  return (
    <SidebarMenuItem
      className='absolute top-0 left-0 flex w-full items-center pb-2'
      style={style}>
      <Button
        className='h-12 w-full border-zinc-800 bg-zinc-900/40 text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100'
        disabled={disabled}
        onClick={onLoadMore}
        type='button'
        variant='outline'>
        {loading ? <Loader2 className='size-4 animate-spin' /> : null}
        <Trans>Load more</Trans>
      </Button>
    </SidebarMenuItem>
  );
}

function TemplateRailLoadingItem({ style }: { style: CSSProperties }) {
  return (
    <SidebarMenuItem
      className='absolute top-0 left-0 w-full pb-2'
      style={style}>
      <div className='flex h-full items-center gap-3 rounded-lg border border-zinc-800 bg-zinc-900/40 p-3'>
        <div className='flex size-9 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-950 text-zinc-500'>
          <Loader2 className='size-4 animate-spin' />
        </div>
        <div className='min-w-0 flex-1 space-y-2'>
          <div className='h-3 w-2/3 rounded-full bg-zinc-800' />
          <div className='h-2.5 w-5/6 rounded-full bg-zinc-900' />
          <div className='h-4 w-16 rounded-full bg-zinc-800/80' />
        </div>
      </div>
    </SidebarMenuItem>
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
  type: string;
  onDelete?: ({ id }: { id: string }) => void;
  iconAssetUrl?: string;
  style: CSSProperties;
}) {
  const isPresetIcon =
    iconAssetUrl && iconPresets.find((item) => item.id === iconAssetUrl);
  return (
    <SidebarMenuItem
      className='absolute top-0 left-0 w-full pb-2'
      style={style}>
      {onDelete && (
        <Button
          variant='ghost'
          type='button'
          className='absolute top-1 right-1'
          onClick={() => onDelete({ id: to })}>
          <Trash2 className='text-destructive' />
        </Button>
      )}
      <Link
        className={cn(
          'flex h-full w-full items-start overflow-hidden rounded-lg border border-transparent bg-zinc-900/40 p-3 text-left text-sm text-zinc-300 outline-hidden ring-sidebar-ring transition-[color,background-color,border-color] hover:bg-zinc-900 hover:text-zinc-100 focus-visible:ring-2',
          active && 'border-orange-500/70 bg-orange-950/20 text-zinc-100'
        )}
        params={{ id: to }}
        to='/token/$id'>
        <div className='flex w-full items-start gap-3'>
          <div className='flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-zinc-800 bg-zinc-950 text-zinc-500'>
            {isPresetIcon ? (
              isPresetIcon.value
            ) : (
              <img
                alt=''
                className='size-full object-cover'
                src={iconAssetUrl}
              />
            )}
          </div>
          <div className='min-w-0 flex-1'>
            <p className='truncate font-medium'>{name}</p>
            <p className='truncate text-[11px] text-zinc-500'>{description}</p>
            <div className='mt-2 flex items-center gap-2'>
              <Badge
                className='border-orange-500/30 bg-orange-500/10 text-[10px] text-orange-200 uppercase'
                variant='outline'>
                {type}
              </Badge>
              {stepCount && (
                <span className='text-[10px] text-zinc-500'>
                  Step: {stepCount}
                </span>
              )}
            </div>
          </div>
        </div>
      </Link>
    </SidebarMenuItem>
  );
}
