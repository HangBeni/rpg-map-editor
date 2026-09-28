import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { Layers, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { toast } from 'sonner';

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
import type {
  TileDefinition,
  TileDefinitionInsert,
} from '@/db/schemas/tile-definition/validation';
import { cn } from '@/utils';
import { getTileTextColor } from '@/utils/tile-data';

import { ComplexTileManager } from './complex-tile-manager';
import { EmptyPanelText } from './empty-panel-text';

function categoryLabel(category: string) {
  switch (category.toLowerCase()) {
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
    default:
      return category;
  }
}

type TileForm = {
  name: string;
  character: string;
  assetId: string | null;
  category: string;
  color: string;
  previewUrl: string | null;
};

export function TileLibraryContent({
  activeTileId,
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
  search,
  setSearch,
  scrollAreaClassName,
  tiles,
}: {
  activeTileId: string | null;
  className?: string;
  onCreateTile: (tile: TileDefinitionInsert) => Promise<TileDefinition>;
  onComplexTileCreated: (tile: TileDefinition) => void;
  onDeleteTile: (id: string) => Promise<unknown>;
  onRetry: () => void;
  onSelectTile: (tile: TileDefinition | null) => void;
  onUploadTileAsset?: (file: File) => Promise<{ id: string }>;
  onUpdateTile: (
    tile: TileDefinitionInsert & { id: string }
  ) => Promise<TileDefinition>;
  isError: boolean;
  isLoading: boolean;
  search: string;
  setSearch: (value: string) => void;
  scrollAreaClassName?: string;
  tiles: TileDefinition[];
}) {
  const { t: translate } = useLingui();
  const [form, setForm] = useState<TileForm | null>(null);
  const [complexOpen, setComplexOpen] = useState(false);
  const [editingComplexTile, setEditingComplexTile] =
    useState<TileDefinition | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const normalizedSearch = search.trim().toLowerCase();
  const filtered = tiles.filter((tile) =>
    `${tile.name} ${tile.character ?? ''} ${tile.category}`
      .toLowerCase()
      .includes(normalizedSearch)
  );
  const groups = new Map<string, TileDefinition[]>();
  for (const tile of filtered) {
    const category = tile.category || 'terrain';
    groups.set(category, [...(groups.get(category) ?? []), tile]);
  }
  const categories = [...groups.entries()].sort(([a], [b]) =>
    a.localeCompare(b)
  );

  const create = () => {
    setEditingId(null);
    setForm({
      name: '',
      character: '',
      assetId: null,
      category: '',
      color: '#4f8f5d',
      previewUrl: null,
    });
  };
  const edit = (tile: TileDefinition) => {
    if (tile.isComplex) {
      setEditingComplexTile(tile);
      setComplexOpen(true);
      return;
    }
    setEditingId(tile.id);
    setForm({
      name: tile.name,
      character: tile.character ?? '',
      assetId: tile.assetId,
      category: tile.category,
      color: tile.color,
      previewUrl: tile.previewUrl,
    });
  };
  const canSave =
    !!form &&
    !!form.name.trim() &&
    (!!form.character || !!form.assetId) &&
    !saving;

  const save = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form || !canSave) return;
    setSaving(true);
    try {
      const payload: TileDefinitionInsert = {
        name: form.name.trim(),
        character: form.character || undefined,
        assetId: form.assetId ?? undefined,
        category: form.category,
        color: form.color,
      };
      const saved = editingId
        ? await onUpdateTile({ ...payload, id: editingId })
        : await onCreateTile(payload);
      if (!editingId) onSelectTile(saved);
      setForm(null);
      setEditingId(null);
    } catch {
      // The editor reports the mutation error and leaves the form open.
    } finally {
      setSaving(false);
    }
  };
  const remove = async (id: string) => {
    try {
      await onDeleteTile(id);
      if (activeTileId === id) onSelectTile(null);
      setDeletingId(null);
    } catch {
      // The editor reports the mutation error.
    }
  };
  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !onUploadTileAsset) return;
    setUploading(true);
    try {
      const uploaded = await onUploadTileAsset(file);
      setForm((current) =>
        current
          ? {
              ...current,
              assetId: uploaded.id,
              previewUrl: URL.createObjectURL(file),
            }
          : current
      );
    } catch (error) {
      toast.error(translate`Failed to upload texture`, {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className={cn('flex min-h-0 flex-1 flex-col', className)}>
      <div className='space-y-2 border-b border-zinc-800 p-3'>
        <div className='flex items-center justify-between'>
          <div className='flex items-center gap-2 text-sm font-semibold'>
            <Layers className='size-4 text-emerald-400' />
            {translate`Tile Library`}
          </div>
          <div className='flex items-center gap-2'>
            <Badge variant='secondary'>{tiles.length}</Badge>
            <Button size='sm' onClick={create} type='button'>
              <Plus />
              {translate`Create`}
            </Button>
          </div>
        </div>
        <Button
          className='w-full'
          size='sm'
          type='button'
          variant='outline'
          onClick={() => {
            setEditingComplexTile(null);
            setComplexOpen(true);
          }}>
          <Layers />
          {translate`Create complex tile`}
        </Button>
        <div className='relative'>
          <Search className='absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-500' />
          <Input
            className='h-9 border-zinc-700 bg-zinc-800/80 pl-9 text-zinc-300'
            onChange={(event) => setSearch(event.target.value)}
            placeholder={translate`Search tiles...`}
            value={search}
          />
        </div>
        {form ? (
          <form
            className='space-y-2 rounded-md border border-zinc-700 p-2'
            onSubmit={save}>
            <Input
              autoFocus
              maxLength={40}
              onChange={(event) =>
                setForm({ ...form, name: event.target.value })
              }
              placeholder={translate`Tile name`}
              required
              value={form.name}
            />
            <div className='flex gap-2'>
              <Input
                aria-label={translate`Tile character`}
                className='w-16 text-center text-lg'
                maxLength={2}
                onChange={(event) =>
                  setForm({
                    ...form,
                    character: Array.from(event.target.value).at(-1) ?? '',
                  })
                }
                placeholder='~'
                value={form.character}
              />
              <Input
                maxLength={32}
                onChange={(event) =>
                  setForm({ ...form, category: event.target.value })
                }
                placeholder={translate`Category`}
                required
                value={form.category}
              />
              <Input
                aria-label={translate`Tile color`}
                className='w-16 p-1'
                onChange={(event) =>
                  setForm({ ...form, color: event.target.value })
                }
                type='color'
                value={form.color}
              />
            </div>
            <div className='flex items-center gap-2'>
              <Button
                disabled={uploading || !onUploadTileAsset}
                size='sm'
                type='button'
                variant='outline'
                onClick={() => fileInputRef.current?.click()}>
                <Upload />
                {uploading ? translate`Uploading…` : translate`Upload texture`}
              </Button>
              {form.previewUrl ? (
                <img
                  alt=''
                  src={form.previewUrl}
                  className='h-8 w-8 rounded-md border border-zinc-700 object-cover'
                />
              ) : null}
              {form.assetId ? (
                <Button
                  size='sm'
                  type='button'
                  variant='ghost'
                  onClick={() =>
                    setForm((current) =>
                      current
                        ? { ...current, assetId: null, previewUrl: null }
                        : current
                    )
                  }>
                  {translate`Remove`}
                </Button>
              ) : null}
              <input
                ref={fileInputRef}
                type='file'
                accept='image/jpeg,image/png,image/webp'
                className='hidden'
                onChange={handleFileChange}
              />
            </div>
            <div className='flex justify-end gap-2'>
              <Button
                onClick={() => {
                  setForm(null);
                  setEditingId(null);
                }}
                type='button'
                variant='ghost'>
                {translate`Cancel`}
              </Button>
              <Button disabled={!canSave} type='submit'>
                {saving ? translate`Saving…` : translate`Save tile`}
              </Button>
            </div>
          </form>
        ) : null}
      </div>

      <ScrollArea className={cn('min-h-0 flex-1', scrollAreaClassName)}>
        <div className='space-y-2 p-3'>
          {isError ? (
            <div role='alert' className='space-y-2 text-sm text-rose-200'>
              <p>{translate`Tile library could not be loaded.`}</p>
              <Button onClick={onRetry} type='button' variant='outline'>
                {translate`Retry`}
              </Button>
            </div>
          ) : isLoading ? (
            <EmptyPanelText>{translate`Loading tiles…`}</EmptyPanelText>
          ) : categories.length === 0 ? (
            <EmptyPanelText>
              {translate`Create a tile to start painting this map.`}
            </EmptyPanelText>
          ) : (
            <Accordion
              className='space-y-3'
              key={categories.map(([category]) => category).join('|')}
              type='multiple'>
              {categories.map(([category, options]) => (
                <AccordionItem
                  className='overflow-hidden rounded-md border border-zinc-800 bg-zinc-950/30'
                  key={category}
                  value={category}>
                  <AccordionTrigger className='h-8 items-center bg-zinc-800/70 px-3 py-0 text-xs font-bold tracking-wide text-zinc-300 uppercase hover:no-underline [&>svg]:text-zinc-500'>
                    <span>{categoryLabel(category)}</span>
                    <Badge className='ml-auto' variant='secondary'>
                      {options.length}
                    </Badge>
                  </AccordionTrigger>
                  <AccordionContent className='p-1 pb-1'>
                    <div className='grid grid-cols-2 gap-1'>
                      {options.map((tile) => (
                        <div className='flex min-w-0 gap-1' key={tile.id}>
                          {deletingId === tile.id ? (
                            <div className='flex h-16 flex-1 flex-col justify-center rounded-md border border-rose-700 bg-rose-950/40 px-2'>
                              <span className='truncate text-xs'>
                                {translate`Delete ${tile.name}?`}
                              </span>
                              <div className='mt-1 flex gap-1'>
                                <Button
                                  onClick={() => setDeletingId(null)}
                                  size='sm'
                                  type='button'
                                  variant='ghost'>
                                  {translate`Cancel`}
                                </Button>
                                <Button
                                  onClick={() => void remove(tile.id)}
                                  size='sm'
                                  type='button'
                                  variant='destructive'>
                                  {translate`Delete`}
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <span
                              aria-pressed={activeTileId === tile.id}
                              className={cn(
                                'flex h-auto min-w-0 flex-1 items-center justify-between gap-2 rounded-md border px-2 text-left text-zinc-200 hover:border-emerald-500/70',
                                activeTileId === tile.id
                                  ? 'border-emerald-400 bg-emerald-950/40'
                                  : 'border-zinc-800 bg-zinc-900/70'
                              )}>
                              <button
                                onClick={() => onSelectTile(tile)}
                                className='grid min-w-0 flex-1 justify-items-center gap-2 self-stretch pt-1'
                                type='button'>
                                {tile.assetId && tile.previewUrl ? (
                                  <img
                                    alt=''
                                    src={tile.previewUrl}
                                    className='size-10 shrink-0 rounded-sm border border-white/10 object-contain'
                                  />
                                ) : (
                                  <span
                                    className='flex size-10 shrink-0 items-center justify-center rounded-sm border border-white/10 text-lg font-bold text-white'
                                    style={{
                                      backgroundColor: tile.color,
                                      color: getTileTextColor(tile.color),
                                    }}>
                                    {tile.character}
                                  </span>
                                )}
                                <span className='min-w-0 truncate text-xs'>
                                  {tile.name}
                                  {tile.width > 1 || tile.height > 1 ? (
                                    <span className='block text-[10px] text-zinc-400'>
                                      {tile.width} × {tile.height}
                                    </span>
                                  ) : null}
                                </span>
                              </button>
                              <div className='grid py-2'>
                                <Button
                                  aria-label={translate`Edit ${tile.name}`}
                                  onClick={() => edit(tile)}
                                  size='icon'
                                  type='button'
                                  variant='ghost'>
                                  <Pencil />
                                </Button>
                                <Button
                                  aria-label={translate`Delete ${tile.name}`}
                                  onClick={() => setDeletingId(tile.id)}
                                  size='icon'
                                  type='button'
                                  variant='ghost'
                                  className='text-rose-400 hover:text-rose-500'>
                                  <Trash2 />
                                </Button>
                              </div>
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          )}
        </div>
      </ScrollArea>

      <div className='border-t border-zinc-800 p-3 text-[11px] leading-4 text-zinc-500'>
        {translate`Select a tile, then click or drag on the map to paint. Complex tiles are placed with a single click.`}
      </div>
      {complexOpen ? (
        <ComplexTileManager
          tile={editingComplexTile ?? undefined}
          onClose={() => {
            setComplexOpen(false);
            setEditingComplexTile(null);
          }}
          onSaved={(tile) => {
            onComplexTileCreated(tile);
            onSelectTile(tile);
          }}
        />
      ) : null}
    </div>
  );
}
