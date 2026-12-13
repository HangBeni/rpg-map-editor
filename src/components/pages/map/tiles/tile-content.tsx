import { useLingui } from '@lingui/react/macro';
import { useRouteContext } from '@tanstack/react-router';
import {
  Check,
  Layers,
  Pencil,
  Plus,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';

import BlockerDialog from '@/components/blocker-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  type TileDefinition,
  type TileDefinitionInsert,
} from '@/db/schemas/tile-definition/validation';
import { cn } from '@/utils';
import { getTileTextColor, getTileCategoryLabel } from '@/utils/tile-data';

import { useEditorSidePanelClose } from '../editor/editor-sidebar';
import { EmptyPanelText } from '../shared/empty-panel-text';
import { ComplexTileManager } from './complex-tile-manager';
import { TileEditorDialog } from './tile-editor-dialog';
import { TileShareDialog } from './tile-share-dialog';

function TilePreview({ tile }: { tile: TileDefinition }) {
  return tile.assetId && tile.previewUrl ? (
    <img
      alt=''
      src={tile.previewUrl}
      loading='lazy'
      decoding='async'
      draggable={false}
      className='pointer-events-none size-full object-contain select-none'
    />
  ) : (
    <span
      className='flex size-full items-center justify-center text-lg font-bold'
      style={{
        backgroundColor: tile.color,
        color: getTileTextColor(tile.color),
      }}>
      {tile.character}
    </span>
  );
}

export function TileLibraryContent({
  activeTileId,
  canPaint,
  className,
  onCreateTile,
  onComplexTileCreated,
  onDeleteTile,
  onRetry,
  onSelectTile,
  onUploadTileAsset,
  onUpdateTile,
  isError,
  isLoading,
  isPainting,
  search,
  setSearch,
  scrollAreaClassName,
  tiles,
}: {
  activeTileId: string | null;
  canPaint: boolean;
  className?: string;
  onCreateTile: (tile: TileDefinitionInsert) => Promise<TileDefinition>;
  onComplexTileCreated: (tile: TileDefinition) => void | Promise<void>;
  onDeleteTile: (id: string) => Promise<unknown>;
  onRetry: () => void;
  onSelectTile: (tile: TileDefinition | null) => void;
  onUploadTileAsset?: (file: File) => Promise<{ id: string }>;
  onUpdateTile: (
    tile: TileDefinitionInsert & { id: string }
  ) => Promise<TileDefinition>;
  isError: boolean;
  isLoading: boolean;
  isPainting: boolean;
  search: string;
  setSearch: (value: string) => void;
  scrollAreaClassName?: string;
  tiles: TileDefinition[];
}) {
  const { t, i18n } = useLingui();
  const { auth } = useRouteContext({ from: '/_protected' });
  const [inspectedTileId, setInspectedTileId] = useState<string | null>(null);
  const [sharingTile, setSharingTile] = useState<TileDefinition | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [complexOpen, setComplexOpen] = useState(false);
  const [editingComplexTile, setEditingComplexTile] =
    useState<TileDefinition | null>(null);
  const [editingTile, setEditingTile] = useState<TileDefinition | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const locale = i18n.locale;
  const normalizedSearch = search.trim().toLocaleLowerCase(locale);
  const categories = useMemo(() => {
    const groups = new Map<string, TileDefinition[]>();
    for (const tile of tiles) {
      const category = tile.category || 'terrain';
      if (
        !`${tile.name} ${tile.character ?? ''} ${category} ${getTileCategoryLabel(category)}`
          .toLocaleLowerCase(locale)
          .includes(normalizedSearch)
      )
        continue;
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
  }, [tiles, normalizedSearch, locale]);
  const closeSheet = useEditorSidePanelClose();
  const selectedTileId = canPaint ? activeTileId : inspectedTileId;
  const selectedTile = tiles.find((tile) => tile.id === selectedTileId);
  const deletingTile = tiles.find((tile) => tile.id === deletingId);
  const matchingCount = categories.reduce(
    (count, [, options]) => count + options.length,
    0
  );
  const select = (tile: TileDefinition | null) => {
    setInspectedTileId(tile?.id ?? null);
    if (canPaint || !tile) onSelectTile(tile);
  };

  const create = () => {
    setEditingTile(null);
    setFormOpen(true);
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
  const remove = async (id: string) => {
    if (deleting) return;
    setDeleting(true);
    try {
      await onDeleteTile(id);
      if (selectedTileId === id) select(null);
      setDeletingId(null);
    } catch {
      // The editor reports the mutation error.
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className={cn('flex min-h-0 flex-1 flex-col overflow-hidden', className)}>
      <div className='shrink-0 space-y-2 border-b border-border p-3'>
        <div className='flex items-center justify-between gap-2'>
          <div className='flex items-center gap-2 text-sm font-semibold text-foreground'>
            <Layers className='size-4 text-primary' />
            {t`Tile Library`}
          </div>
          <span
            className='text-xs text-muted-foreground tabular-nums'
            aria-live='polite'>
            {normalizedSearch
              ? `${matchingCount} / ${tiles.length}`
              : tiles.length}
          </span>
        </div>
        <div className='relative'>
          <Search className='pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground' />
          <Input
            aria-label={t`Search tiles...`}
            className='h-8 border-input bg-background pr-9 pl-8 text-xs text-foreground'
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t`Search tiles...`}
            value={search}
          />
          {!!search && (
            <Button
              aria-label={t`Clear search`}
              title={t`Clear search`}
              className='absolute top-0 right-0 size-8 text-muted-foreground'
              onClick={() => setSearch('')}
              size='icon'
              type='button'
              variant='ghost'>
              <X className='size-3.5' />
            </Button>
          )}
        </div>
      </div>

      <ScrollArea
        type='always'
        className={cn(
          'min-h-0 flex-1 bg-muted/40 **:data-[slot=scroll-area-viewport]:overscroll-contain',
          scrollAreaClassName
        )}>
        <div className='@container px-2 pr-3 pb-3'>
          {isError ? (
            <div
              role='alert'
              className='space-y-2 p-2 text-sm text-destructive'>
              <p>{t`Tile library could not be loaded.`}</p>
              <Button onClick={onRetry} type='button' variant='outline'>
                {t`Retry`}
              </Button>
            </div>
          ) : isLoading ? (
            <div className='p-2' role='status'>
              <EmptyPanelText>{t`Loading tiles…`}</EmptyPanelText>
            </div>
          ) : categories.length === 0 ? (
            <div className='flex flex-col items-center gap-3 px-5 py-8 text-center'>
              <Layers aria-hidden className='size-8 text-primary/70' />
              <EmptyPanelText>
                {normalizedSearch
                  ? t`No tiles match your search.`
                  : t`Create a tile to start painting this map.`}
              </EmptyPanelText>
              {!!normalizedSearch && (
                <Button
                  onClick={() => setSearch('')}
                  size='sm'
                  type='button'
                  variant='outline'>
                  {t`Clear search`}
                </Button>
              )}
            </div>
          ) : (
            <div
              className='grid [--columns:5] @xs:[--columns:6] @sm:[--columns:8]'
              style={{
                backgroundImage:
                  'linear-gradient(to right, transparent calc(100% - 1px), var(--border) 0), linear-gradient(to bottom, transparent calc(100% - 1px), var(--border) 0)',
                gridTemplateColumns: 'repeat(var(--columns), minmax(0, 1fr))',
                gridAutoRows: 'calc(100cqw / var(--columns))',
                backgroundSize:
                  'calc(100% / var(--columns)) calc(100cqw / var(--columns))',
              }}>
              {categories.map(([category, options]) => (
                <Fragment key={category}>
                  <h3 className='col-span-full flex items-center px-2 text-xs font-normal text-muted-foreground'>
                    {getTileCategoryLabel(category)}
                  </h3>
                  {options.map((tile) => (
                    <button
                      key={tile.id}
                      type='button'
                      aria-label={`${tile.name}, ${tile.width} × ${tile.height}`}
                      aria-pressed={selectedTileId === tile.id}
                      title={`${tile.name}\n${getTileCategoryLabel(category)} · ${tile.width} × ${tile.height}${tile.createdBy !== auth?.user.id ? `\n${t`Shared with you`}` : ''}`}
                      onClick={() => {
                        select(tile);
                        if (canPaint) closeSheet?.();
                      }}
                      className={cn(
                        'relative min-w-0 overflow-hidden p-0.5 -outline-offset-2 hover:bg-accent/40 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ring',
                        selectedTileId === tile.id && 'z-1 bg-primary/15'
                      )}
                      style={{
                        gridColumn: `span ${Math.min(tile.width, 3)}`,
                        gridRow: `span ${Math.min(tile.height, 3)}`,
                      }}>
                      <TilePreview tile={tile} />
                      {selectedTileId === tile.id && (
                        <span className='pointer-events-none absolute top-0 right-0 bg-primary p-0.5 text-primary-foreground'>
                          <Check className='size-2.5' strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  ))}
                </Fragment>
              ))}
            </div>
          )}
        </div>
      </ScrollArea>

      <div className='shrink-0 space-y-2 border-t border-border bg-muted p-3'>
        {selectedTile ? (
          <>
            <div className='flex min-w-0 items-center gap-2'>
              <div
                className='size-10 shrink-0 border border-primary/60 bg-background p-0.5'
                title={selectedTile.name}
                role='img'
                aria-label={selectedTile.name}>
                <TilePreview tile={selectedTile} />
              </div>
              <div className='min-w-0 flex-1 text-xs'>
                <p className='truncate text-foreground'>
                  {getTileCategoryLabel(selectedTile.category)}
                </p>
                <p className='text-muted-foreground'>
                  {selectedTile.width} × {selectedTile.height}
                </p>
                {selectedTile.createdBy !== auth?.user.id && (
                  <p className='truncate text-[10px] text-muted-foreground'>{t`Shared with you`}</p>
                )}
              </div>
              {selectedTile.createdBy === auth?.user.id && (
                <div className='flex shrink-0'>
                  <Button
                    aria-label={t`Edit ${selectedTile.name}`}
                    title={t`Edit ${selectedTile.name}`}
                    className='size-8 text-foreground'
                    disabled={formOpen}
                    onClick={() => edit(selectedTile)}
                    size='icon'
                    type='button'
                    variant='ghost'>
                    <Pencil className='size-3.5' />
                  </Button>
                  <Button
                    aria-label={t`Share ${selectedTile.name}`}
                    title={t`Share ${selectedTile.name}`}
                    className='size-8 text-foreground'
                    onClick={() => setSharingTile(selectedTile)}
                    size='icon'
                    type='button'
                    variant='ghost'>
                    <Share2 className='size-3.5' />
                  </Button>
                  <Button
                    aria-label={t`Delete ${selectedTile.name}`}
                    title={t`Delete ${selectedTile.name}`}
                    className='size-8 text-destructive hover:text-destructive'
                    onClick={() => setDeletingId(selectedTile.id)}
                    size='icon'
                    type='button'
                    variant='ghost'>
                    <Trash2 className='size-3.5' />
                  </Button>
                </div>
              )}
              <Button
                aria-label={t`Clear selection`}
                title={t`Clear selection`}
                className='size-8 text-muted-foreground'
                onClick={() => select(null)}
                size='icon'
                type='button'
                variant='ghost'>
                <X className='size-3.5' />
              </Button>
            </div>
            <p className='text-[11px] leading-4 text-muted-foreground'>
              {!canPaint
                ? t`Only map owners and GMs can paint tiles`
                : !isPainting
                  ? t`Select a tile from the library to paint`
                  : selectedTile.width > 1 || selectedTile.height > 1
                    ? t`Click on the map to place the full tile.`
                    : t`Click or drag on the map to paint.`}
            </p>
          </>
        ) : (
          <p className='text-[11px] leading-4 text-muted-foreground'>
            {canPaint
              ? t`Select a tile from the library to paint`
              : t`Only map owners and GMs can paint tiles`}
          </p>
        )}
        <div className='flex flex-wrap gap-2'>
          <Button
            className='min-h-10 flex-1 text-xs'
            size='sm'
            onClick={create}
            type='button'
            disabled={formOpen}>
            <Plus className='size-3.5' />
            {t`Create tile`}
          </Button>
          <Button
            className='min-h-10 flex-1 border-input bg-background text-xs text-foreground hover:bg-accent'
            size='sm'
            type='button'
            variant='outline'
            disabled={formOpen}
            onClick={() => {
              setEditingComplexTile(null);
              setComplexOpen(true);
            }}>
            <Layers className='size-3.5' />
            {t`Create complex tile`}
          </Button>
        </div>
      </div>

      {formOpen && (
        <TileEditorDialog
          key={editingTile?.id ?? 'create'}
          tile={editingTile}
          tiles={tiles}
          onCreateTile={onCreateTile}
          onUpdateTile={onUpdateTile}
          onUploadTileAsset={onUploadTileAsset}
          onCreated={select}
          onClose={() => {
            setFormOpen(false);
            setEditingTile(null);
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
          pending={deleting}
          onCancel={() => setDeletingId(null)}
          onProceed={() => remove(deletingTile.id)}
        />
      )}
      {complexOpen && (
        <ComplexTileManager
          tile={editingComplexTile ?? undefined}
          onClose={() => {
            setComplexOpen(false);
            setEditingComplexTile(null);
          }}
          onSaved={async (tile) => {
            await onComplexTileCreated(tile);
            select(tile);
          }}
        />
      )}
      {sharingTile && (
        <TileShareDialog
          tile={sharingTile}
          onClose={() => setSharingTile(null)}
        />
      )}
    </div>
  );
}
