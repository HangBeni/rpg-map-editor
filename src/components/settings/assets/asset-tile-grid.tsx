import { useLingui } from '@lingui/react/macro';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { Layers, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
import { ComplexTileManager } from '@/components/pages/map/tiles/complex-tile-manager';
import { TileEditorDialog } from '@/components/pages/map/tiles/tile-editor-dialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  type TileDefinition,
  type TileDefinitionInsert,
} from '@/db/schemas/tile-definition/validation';
import { uploadAsset } from '@/server/upload-asset';
import type { InventoryItem } from '@/trpc/routers/asset';
import { compressImage } from '@/utils/image-upload';
import { getTileCategoryLabel, getTileTextColor } from '@/utils/tile-data';

function TilePreview({ tile }: { tile: TileDefinition }) {
  return tile.assetId && tile.previewUrl ? (
    <img
      alt=''
      src={tile.previewUrl}
      loading='lazy'
      decoding='async'
      draggable={false}
      data-complex={tile.isComplex}
      className='pointer-events-none absolute inset-0 size-full object-cover select-none data-[complex=true]:object-fill'
    />
  ) : (
    <span
      aria-hidden
      className='pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden p-1 text-center text-xl font-bold'
      style={{
        backgroundColor: tile.color,
        color: getTileTextColor(tile.color),
      }}>
      {tile.character}
    </span>
  );
}

export function AssetTileGrid({
  assets = [],
  onRenameAsset,
  onDeleteAsset,
  onUploadAsset,
}: {
  assets?: InventoryItem[];
  onRenameAsset?: (item: InventoryItem) => void;
  onDeleteAsset?: (item: InventoryItem) => void;
  onUploadAsset: () => void;
}) {
  const { t, i18n } = useLingui();
  const { trpc, queryClient } = useRouteContext({ from: '/_protected' });
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [complexOpen, setComplexOpen] = useState(false);
  const [editingTile, setEditingTile] = useState<TileDefinition | null>(null);
  const [editingComplexTile, setEditingComplexTile] =
    useState<TileDefinition | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const tilesQuery = useQuery(trpc.tileDefinition.list.queryOptions());
  const tiles = useMemo(() => tilesQuery.data ?? [], [tilesQuery.data]);

  // Assets that are not referenced by any tile definition
  const tileAssetIds = useMemo(
    () => new Set(tiles.map((t) => t.assetId).filter(Boolean)),
    [tiles]
  );
  const looseAssets = useMemo(
    () => assets.filter((a) => !tileAssetIds.has(a.id)),
    [assets, tileAssetIds]
  );

  const createTile = useMutation(
    trpc.tileDefinition.create.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: trpc.tileDefinition.list.pathKey(),
        });
      },
      onError: (error) => {
        toast.error(t`Error during action`, {
          description: Error.isError(error) ? error.message : undefined,
        });
      },
    })
  );
  const updateTile = useMutation(
    trpc.tileDefinition.update.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: trpc.tileDefinition.list.pathKey(),
        });
      },
      onError: (error) => {
        toast.error(t`Error during action`, {
          description: Error.isError(error) ? error.message : undefined,
        });
      },
    })
  );
  const deleteTile = useMutation(
    trpc.tileDefinition.delete.mutationOptions({
      onSuccess: () => {
        toast.success(t`Tile deleted`);
        void queryClient.invalidateQueries({
          queryKey: trpc.tileDefinition.list.pathKey(),
        });
        setDeletingId(null);
      },
      onError: (error) => {
        toast.error(t`Could not delete the tile`, {
          description: Error.isError(error) ? error.message : undefined,
        });
        setDeletingId(null);
      },
    })
  );

  const locale = i18n.locale;
  const normalizedSearch = search.trim().toLocaleLowerCase(locale);

  const filtered = useMemo(() => {
    if (!normalizedSearch) return tiles;
    return tiles.filter((tile) =>
      `${tile.name} ${tile.character ?? ''} ${tile.category} ${getTileCategoryLabel(tile.category)}`
        .toLocaleLowerCase(locale)
        .includes(normalizedSearch)
    );
  }, [tiles, normalizedSearch, locale]);

  const categories = useMemo(() => {
    const groups = new Map<string, TileDefinition[]>();
    for (const tile of filtered) {
      const category = tile.category || 'terrain';
      const group = groups.get(category);
      if (group) group.push(tile);
      else groups.set(category, [tile]);
    }
    return [...groups.entries()]
      .sort(([a], [b]) =>
        getTileCategoryLabel(a).localeCompare(getTileCategoryLabel(b), locale)
      )
      .map(
        ([category, options]) =>
          [
            category,
            options.sort((a, b) => a.name.localeCompare(b.name, locale)),
          ] as const
      );
  }, [filtered, locale]);

  const handleCreateTile = async (tile: TileDefinitionInsert) => {
    const created = await createTile.mutateAsync(tile);
    return created;
  };

  const handleUpdateTile = async (
    tile: TileDefinitionInsert & { id: string }
  ) => {
    const updated = await updateTile.mutateAsync(tile);
    return updated;
  };

  const handleUploadTileAsset = async (file: File) => {
    const formData = new FormData();
    formData.append('file', await compressImage(file));
    formData.append('folder', 'tiles');
    return uploadAsset({ data: formData });
  };

  const handleSelectTileAsset = () => {
    void queryClient.invalidateQueries({
      queryKey: trpc.asset.inventory.queryKey(),
    });
  };

  const edit = (tile: TileDefinition) => {
    if (tile.isComplex) {
      setEditingComplexTile(tile);
      setComplexOpen(true);
    } else {
      setEditingTile(tile);
      setFormOpen(true);
    }
  };

  const deletingTile = tiles.find((tile) => tile.id === deletingId);

  return (
    <div className='flex min-w-0 flex-col gap-4'>
      <div className='flex flex-wrap items-center gap-2'>
        <div className='relative w-full sm:w-auto sm:max-w-80 sm:min-w-48 sm:flex-1'>
          <Search
            aria-hidden
            className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground'
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t`Search tiles...`}
            aria-label={t`Search tiles...`}
            className='h-11 pr-12 pl-9 sm:h-9 pointer-coarse:h-11'
          />
          {!!search && (
            <Button
              aria-label={t`Clear search`}
              className='absolute top-0 right-0 size-11 text-muted-foreground sm:size-9 pointer-coarse:size-11'
              onClick={() => setSearch('')}
              size='icon'
              type='button'
              variant='ghost'>
              <X className='size-3.5' />
            </Button>
          )}
        </div>
        <Button
          className='min-h-11 sm:min-h-9 pointer-coarse:min-h-11'
          size='sm'
          onClick={() => {
            setEditingTile(null);
            setFormOpen(true);
          }}
          type='button'
          disabled={formOpen}>
          <Plus className='size-3.5' />
          {t`Create tile`}
        </Button>
        <Button
          className='min-h-11 sm:min-h-9 pointer-coarse:min-h-11'
          size='sm'
          type='button'
          variant='outline'
          disabled={complexOpen}
          onClick={() => {
            setEditingComplexTile(null);
            setComplexOpen(true);
          }}>
          <Layers className='size-3.5' />
          {t`Create complex tile`}
        </Button>
        <Button
          className='min-h-11 sm:min-h-9 pointer-coarse:min-h-11'
          size='sm'
          type='button'
          variant='outline'
          onClick={onUploadAsset}>
          <Upload aria-hidden className='size-3.5' />
          {t`Upload asset`}
        </Button>
        <span className='ml-auto text-sm text-muted-foreground tabular-nums'>
          {normalizedSearch
            ? `${filtered.length} / ${tiles.length}`
            : tiles.length}
        </span>
      </div>

      {tiles.length === 0 && looseAssets.length === 0 ? (
        <p className='border-y py-8 text-center text-sm text-muted-foreground'>{t`No tiles yet. Create one below.`}</p>
      ) : (
        <div className='space-y-5'>
          {categories.map(([category, options]) => (
            <section key={category} className='space-y-3'>
              <h2 className='min-w-0 border-b pb-2 text-sm font-semibold wrap-break-word'>
                {getTileCategoryLabel(category)}
              </h2>
              <div
                className='overflow-x-auto border bg-background'
                role='region'
                aria-label={getTileCategoryLabel(category)}
                tabIndex={0}>
                <div className='min-w-120'>
                  <div className='relative grid min-h-36 auto-rows-12 grid-cols-[repeat(auto-fill,3rem)]'>
                    {options.map((tile) => (
                      <DropdownMenu key={tile.id}>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type='button'
                            variant='ghost'
                            className='relative h-full! w-full overflow-hidden bg-transparent! p-0! -outline-offset-2! hover:outline-2 hover:outline-ring focus-visible:z-10 active:transform-none! data-[state=open]:outline-2 data-[state=open]:outline-ring'
                            aria-label={`${tile.name}, ${tile.width} × ${tile.height}`}
                            title={`${tile.name}, ${tile.width} × ${tile.height}`}
                            style={{
                              gridColumn: `span ${tile.width}`,
                              gridRow: `span ${tile.height}`,
                            }}>
                            <div className='absolute inset-1.5'>
                              <TilePreview tile={tile} />
                            </div>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align='start'
                          className='w-56 motion-reduce:animate-none'>
                          <DropdownMenuLabel className='wrap-anywhere'>
                            {tile.name}
                            <span className='block text-xs font-normal text-muted-foreground tabular-nums'>
                              {tile.width} × {tile.height}
                            </span>
                          </DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className='min-h-11'
                            onSelect={() => edit(tile)}>
                            <Pencil className='size-4' />
                            {t`Edit`}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className='min-h-11'
                            variant='destructive'
                            onSelect={() => setDeletingId(tile.id)}>
                            <Trash2 className='size-4' />
                            {t`Delete`}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ))}
                    <div
                      className='pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-size-[3rem_3rem] opacity-30'
                      aria-hidden
                    />
                  </div>
                </div>
              </div>
            </section>
          ))}
          {looseAssets.length > 0 && (
            <section className='space-y-3'>
              <h2 className='min-w-0 border-b pb-2 text-sm font-semibold wrap-break-word'>
                {t`Uploaded images`}
              </h2>
              <div className='grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4 lg:grid-cols-6'>
                {looseAssets.map((asset) => (
                  <div key={asset.id} className='min-w-0'>
                    <div className='aspect-square overflow-hidden bg-muted'>
                      {asset.previewUrl ? (
                        <img
                          alt={asset.name ?? ''}
                          src={asset.previewUrl}
                          loading='lazy'
                          decoding='async'
                          className='pointer-events-none size-full object-contain select-none'
                        />
                      ) : null}
                    </div>
                    <p
                      className='truncate py-2 text-sm font-medium'
                      title={asset.name ?? asset.id}>
                      {asset.name ?? asset.id.slice(0, 8)}
                    </p>
                    <div className='flex items-center'>
                      {onRenameAsset && (
                        <Button
                          className='size-11 sm:size-9 pointer-coarse:size-11'
                          size='icon'
                          variant='ghost'
                          aria-label={t`Rename asset`}
                          title={t`Rename asset`}
                          type='button'
                          onClick={() => onRenameAsset(asset)}>
                          <Pencil className='size-4' />
                        </Button>
                      )}
                      {onDeleteAsset && (
                        <Button
                          size='icon'
                          variant='ghost'
                          className='size-11 text-destructive hover:text-destructive sm:size-9 pointer-coarse:size-11'
                          aria-label={t`Delete this asset?`}
                          title={t`Delete this asset?`}
                          type='button'
                          onClick={() => onDeleteAsset(asset)}>
                          <Trash2 className='size-4' />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {formOpen && (
        <TileEditorDialog
          key={editingTile?.id ?? 'create'}
          tile={editingTile}
          tiles={tiles}
          onCreateTile={handleCreateTile}
          onUpdateTile={handleUpdateTile}
          onUploadTileAsset={handleUploadTileAsset}
          onSelectTileAsset={handleSelectTileAsset}
          onCreated={() => {}}
          onClose={() => {
            setFormOpen(false);
            setEditingTile(null);
          }}
        />
      )}

      {complexOpen && (
        <ComplexTileManager
          tile={editingComplexTile ?? undefined}
          onClose={() => {
            setComplexOpen(false);
            setEditingComplexTile(null);
          }}
          onSaved={async () => {
            await queryClient.invalidateQueries({
              queryKey: trpc.tileDefinition.list.pathKey(),
            });
          }}
        />
      )}

      {deletingTile && (
        <BlockerDialog
          open
          title={t`Delete ${deletingTile.name}?`}
          description={t`Remove this tile from the library? This cannot be undone.`}
          confirmLabel={t`Delete`}
          destructive
          pending={deleteTile.isPending}
          onCancel={() => setDeletingId(null)}
          onProceed={() => deleteTile.mutate({ id: deletingTile.id })}
        />
      )}
    </div>
  );
}
