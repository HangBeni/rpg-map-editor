import { useLingui } from '@lingui/react/macro';
import {
  useInfiniteQuery,
  useMutation,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { createFileRoute, notFound } from '@tanstack/react-router';
import { LibraryBig, Search, TriangleAlert } from 'lucide-react';
import { type CSSProperties, useMemo, useState } from 'react';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
import TagFilter from '@/components/pages/token-template/tag-filter';
import {
  NewTemplateLink,
  TemplateRailItem,
  TemplateRailLoadMoreItem,
  TemplateRailLoadingItem,
  type TemplateRailListItem,
  VirtualRailList,
} from '@/components/pages/token-template/template-rail';
import { TokenImportDialog } from '@/components/pages/token-template/token-import-dialog';
import TokenSheet from '@/components/pages/token-template/token-sheet';
import { Button } from '@/components/ui/button';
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
import { normalizeTokenTemplateMetadata } from '@/db/schemas/token-template/metadata/validation';
import type { TokenTemplateWithAccess } from '@/db/schemas/token-template/validation';
import { useDebounce } from '@/hooks/use-debounce';
import { useIsMobile } from '@/hooks/use-mobile';
import type { TokenTableSortColumn } from '@/utils/schemas/browsing';
import { tokenTemplateListInfiniteQueryConfig } from '@/utils/trpc';
import '@/styles/token-sheet.css';

const tokenTemplateRailQueryInput = {
  limit: 10,
  sorting: [
    {
      id: 'name' as TokenTableSortColumn,
      desc: true,
    },
  ],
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
  tokenTemplate?: TokenTemplateWithAccess;
}) {
  const { t } = useLingui();
  const navigate = Route.useNavigate();
  const { auth, trpc, queryClient } = Route.useRouteContext();
  const [search, setSearch] = useState<string | undefined>(undefined);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [pendingDeletion, setPendingDeletion] = useState<{
    id: string;
    name: string;
  } | null>(null);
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
    refetch,
  } = useInfiniteQuery(
    trpc.tokenTemplate.list.infiniteQueryOptions(
      queryInput,
      tokenTemplateListInfiniteQueryConfig
    )
  );
  const refreshAfterDelete = async (deletedId: string) => {
    await queryClient.invalidateQueries({
      queryKey: trpc.tokenTemplate.list.pathKey(),
    });
    queryClient.removeQueries({
      queryKey: trpc.tokenTemplate.getById.queryKey({ id: deletedId }),
    });
    if (deletedId !== activeId) return;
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
        ignoreBlocker: true,
      });
      return;
    }
    await navigate({
      to: '/dashboard',
      search: { types: ['tokens'] },
      ignoreBlocker: true,
    });
  };
  const { mutate: deleteTemplate, isPending: deleting } = useMutation(
    trpc.tokenTemplate.delete.mutationOptions({
      onSuccess: async (deleted) => {
        if (!deleted) {
          toast.error(t`Failed to delete template`);
          return;
        }
        await refreshAfterDelete(deleted.id);
        setPendingDeletion(null);
        toast.success(t`Template deleted`);
      },
      onError: (error) => {
        toast.error(t`Failed to delete template`, {
          description: error.message,
        });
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
        movementUnit={metadata.movementUnit}
        style={style}
        to={template.id}
        type={metadata.type}
        onDelete={
          template.createdBy === auth?.user.id
            ? () => setPendingDeletion({ id: template.id, name: template.name })
            : undefined
        }
      />
    );
  };
  return (
    <SidebarProvider
      defaultOpen
      style={{ '--sidebar-width': '18rem' } as CSSProperties}
      className='min-h-[calc(100svh-3.5rem)]'>
      <Sidebar
        collapsible='offcanvas'
        className='top-14 h-[calc(100svh-3.5rem)]'>
        <SidebarHeader className='border-b border-border p-3'>
          <SidebarMenu className='gap-3'>
            <SidebarMenuItem className='text-base font-semibold'>
              <div className='flex w-full items-center justify-between gap-3'>
                <div className='flex min-w-0 items-center gap-2'>
                  <div className='flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary'>
                    <LibraryBig className='size-4' />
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
              <TokenImportDialog compact className='w-full justify-start' />
            </SidebarMenuItem>
            <SidebarMenuItem>
              <Search
                aria-hidden='true'
                className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground'
              />
              <Input
                className='pl-9'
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
                  <div
                    role='alert'
                    className='flex flex-col items-center gap-3 p-3 text-center text-sm wrap-anywhere'>
                    <TriangleAlert className='size-4 text-destructive' />
                    <p>{error.message}</p>
                    <Button
                      type='button'
                      variant='outline'
                      onClick={() => refetch()}>{t`Retry`}</Button>
                  </div>
                </div>
              ) : !isLoading && !railItems.length ? (
                <p
                  className='p-4 text-center text-sm text-muted-foreground'
                  role='status'>
                  {search || selectedTags.length
                    ? t`No matching entries.`
                    : t`No tokens found.`}
                </p>
              ) : isMobile ? (
                <div className='h-full overflow-y-auto pr-1'>
                  <SidebarMenu className='gap-1'>
                    {showInitialLoadingRows ? (
                      Array.from({
                        length: 3,
                      }).map((_, index) => (
                        <TemplateRailLoadingItem key={index} />
                      ))
                    ) : (
                      <>
                        {railItems.map((railItem) => renderRailItem(railItem))}
                        {hasNextPage && (
                          <TemplateRailLoadMoreItem
                            disabled={isFetchingNextPage}
                            loading={isFetchingNextPage}
                            onLoadMore={async () => {
                              await fetchNextPage();
                            }}
                          />
                        )}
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
        open={!!pendingDeletion}
        title={pendingDeletion && t`Delete ${pendingDeletion.name}?`}
        description={t`This permanently deletes the template.`}
        confirmLabel={t`Delete`}
        destructive
        pending={deleting}
        onCancel={() => setPendingDeletion(null)}
        onProceed={() => {
          if (pendingDeletion) deleteTemplate({ id: pendingDeletion.id });
        }}
      />
    </SidebarProvider>
  );
}
