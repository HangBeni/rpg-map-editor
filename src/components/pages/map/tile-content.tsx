import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { useSelector } from '@tanstack/react-form';
import { useRouteContext } from '@tanstack/react-router';
import {
  Layers,
  Pencil,
  Plus,
  Search,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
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
import {
  tileDefinitionFormSchema,
  type TileDefinition,
  type TileDefinitionInsert,
} from '@/db/schemas/tile-definition/validation';
import { useObjectUrl } from '@/hooks/use-object-url';
import { cn } from '@/utils';
import { useAppForm } from '@/utils/form';
import { getTileTextColor } from '@/utils/tile-data';

import { ComplexTileManager } from './complex-tile-manager';
import { EmptyPanelText } from './empty-panel-text';
import { TileShareDialog } from './tile-share-dialog';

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
  previewFile?: File;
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
  search: string;
  setSearch: (value: string) => void;
  scrollAreaClassName?: string;
  tiles: TileDefinition[];
}) {
  const { t } = useLingui();
  const { auth } = useRouteContext({ from: '/_protected' });
  const [sharingTile, setSharingTile] = useState<TileDefinition | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [complexOpen, setComplexOpen] = useState(false);
  const [editingComplexTile, setEditingComplexTile] =
    useState<TileDefinition | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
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
    if (saving || uploading) return;
    setEditingId(null);
    setFormOpen(true);
    form.reset(
      {
        name: '',
        character: '',
        assetId: null,
        category: '',
        color: '#4f8f5d',
        previewUrl: null,
      },
      { keepDefaultValues: true }
    );
  };
  const edit = (tile: TileDefinition) => {
    if (saving || uploading) return;
    if (tile.isComplex) {
      setEditingComplexTile(tile);
      setComplexOpen(true);
      return;
    }
    setEditingId(tile.id);
    setFormOpen(true);
    form.reset(
      {
        name: tile.name,
        character: tile.character ?? '',
        assetId: tile.assetId,
        category: tile.category,
        color: tile.color,
        previewUrl: tile.previewUrl,
      },
      { keepDefaultValues: true }
    );
  };
  const form = useAppForm({
    defaultValues: {
      name: '',
      character: '',
      assetId: null,
      category: '',
      color: '#4f8f5d',
      previewUrl: null,
      previewFile: undefined,
    } as TileForm,
    validators: { onSubmit: tileDefinitionFormSchema },
    onSubmit: async ({ value }) => {
      if (uploading) return;
      try {
        const payload: TileDefinitionInsert = {
          name: value.name.trim(),
          character: value.character || undefined,
          assetId: value.assetId ?? undefined,
          category: value.category.trim(),
          color: value.color,
        };
        const saved = editingId
          ? await onUpdateTile({ ...payload, id: editingId })
          : await onCreateTile(payload);
        if (!editingId) onSelectTile(saved);
        setFormOpen(false);
        setEditingId(null);
      } catch {
        // The editor reports the mutation error and leaves the form open.
      }
    },
  });
  const values = useSelector(form.store, (state) => state.values);
  const saving = useSelector(form.store, (state) => state.isSubmitting);
  const uploadedPreviewUrl = useObjectUrl(values.previewFile);
  const formPreviewUrl = values.previewFile
    ? uploadedPreviewUrl
    : values.previewUrl;
  const canSave =
    !!values.name.trim() &&
    !!values.category.trim() &&
    (!!values.character || !!values.assetId) &&
    !saving &&
    !uploading;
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
      if (formOpen) {
        form.setFieldValue('assetId', uploaded.id);
        form.setFieldValue('previewUrl', null);
        form.setFieldValue('previewFile', file);
      }
    } catch (error) {
      toast.error(t`Failed to upload texture`, {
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
            {t`Tile Library`}
          </div>
          <div className='flex items-center gap-2'>
            <Badge variant='secondary'>{tiles.length}</Badge>
            <Button
              size='sm'
              onClick={create}
              type='button'
              disabled={saving || uploading}>
              <Plus />
              {t`Create`}
            </Button>
          </div>
        </div>
        <Button
          className='w-full'
          size='sm'
          type='button'
          variant='outline'
          disabled={saving || uploading}
          onClick={() => {
            setEditingComplexTile(null);
            setComplexOpen(true);
          }}>
          <Layers />
          {t`Create complex tile`}
        </Button>
        <div className='relative'>
          <Search className='absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-500' />
          <Input
            className='h-9 border-zinc-700 bg-zinc-800/80 pl-9 text-zinc-300'
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t`Search tiles...`}
            value={search}
          />
        </div>
        {formOpen && (
          <form.Form
            form={form}
            className='space-y-2 rounded-md border border-zinc-700 p-2'
            submitDisabled={uploading}>
            <fieldset disabled={saving || uploading} className='space-y-2'>
              <form.AppField name='name'>
                {({ TextField }) => (
                  <TextField
                    autoFocus
                    maxLength={40}
                    placeholder={t`Tile name`}
                    aria-label={t`Tile name`}
                  />
                )}
              </form.AppField>
              <div className='flex gap-2'>
                <form.AppField name='character'>
                  {(field) => (
                    <field.TextField
                      aria-label={t`Tile character`}
                      className='w-16 text-center text-lg'
                      maxLength={2}
                      required={false}
                      placeholder='~'
                      onChange={(event) =>
                        field.handleChange(
                          Array.from(event.target.value).at(-1) ?? ''
                        )
                      }
                    />
                  )}
                </form.AppField>
                <form.AppField name='category'>
                  {({ TextField }) => (
                    <TextField
                      maxLength={32}
                      placeholder={t`Category`}
                      aria-label={t`Category`}
                    />
                  )}
                </form.AppField>
                <form.AppField name='color'>
                  {({ TextField }) => (
                    <TextField
                      aria-label={t`Tile color`}
                      className='w-16 p-1'
                      type='color'
                    />
                  )}
                </form.AppField>
              </div>
              <div className='flex items-center gap-2'>
                <Button
                  disabled={uploading || !onUploadTileAsset}
                  size='sm'
                  type='button'
                  variant='outline'
                  onClick={() => fileInputRef.current?.click()}>
                  <Upload />
                  {uploading ? t`Uploading…` : t`Upload texture`}
                </Button>
                {formPreviewUrl && (
                  <img
                    alt=''
                    src={formPreviewUrl}
                    className='h-8 w-8 rounded-md border border-zinc-700 object-cover'
                  />
                )}
                {values.assetId && (
                  <Button
                    size='sm'
                    type='button'
                    variant='ghost'
                    onClick={() => {
                      form.setFieldValue('assetId', null);
                      form.setFieldValue('previewUrl', null);
                      form.setFieldValue('previewFile', undefined);
                    }}>
                    {t`Remove`}
                  </Button>
                )}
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
                    setFormOpen(false);
                    setEditingId(null);
                  }}
                  type='button'
                  variant='ghost'>
                  {t`Cancel`}
                </Button>
                <form.SubmitButton disabled={!canSave}>
                  {saving ? t`Saving…` : t`Save tile`}
                </form.SubmitButton>
              </div>
            </fieldset>
          </form.Form>
        )}
      </div>

      <ScrollArea className={cn('min-h-0 flex-1', scrollAreaClassName)}>
        <div className='space-y-2 p-3'>
          {isError ? (
            <div role='alert' className='space-y-2 text-sm text-rose-200'>
              <p>{t`Tile library could not be loaded.`}</p>
              <Button onClick={onRetry} type='button' variant='outline'>
                {t`Retry`}
              </Button>
            </div>
          ) : isLoading ? (
            <EmptyPanelText>{t`Loading tiles…`}</EmptyPanelText>
          ) : categories.length === 0 ? (
            <EmptyPanelText>
              {t`Create a tile to start painting this map.`}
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
                    <div className='grid grid-cols-[repeat(auto-fit,minmax(min(100%,120px),1fr))] gap-1'>
                      {options.map((tile) => (
                        <div className='relative flex min-w-0' key={tile.id}>
                          {deletingId === tile.id ? (
                            <div className='flex h-16 flex-1 flex-col justify-center rounded-md border border-rose-700 bg-rose-950/40 px-2'>
                              <span className='truncate text-xs'>
                                {t`Delete ${tile.name}?`}
                              </span>
                              <div className='mt-1 flex gap-1'>
                                <Button
                                  onClick={() => setDeletingId(null)}
                                  size='sm'
                                  type='button'
                                  variant='ghost'>
                                  {t`Cancel`}
                                </Button>
                                <Button
                                  onClick={async () => {
                                    await remove(tile.id);
                                  }}
                                  size='sm'
                                  type='button'
                                  variant='destructive'>
                                  {t`Delete`}
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <span
                              aria-pressed={activeTileId === tile.id}
                              className={cn(
                                'grid h-auto min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] rounded-md border p-1 text-left text-zinc-200 hover:border-emerald-500/70',
                                activeTileId === tile.id
                                  ? 'border-emerald-400 bg-emerald-950/40'
                                  : 'border-zinc-800 bg-zinc-900/70'
                              )}>
                              <button
                                onClick={() => onSelectTile(tile)}
                                className='grid min-w-0 justify-items-center gap-2 self-stretch pt-1'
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
                                  {tile.createdBy !== auth?.user.id && (
                                    <span className='block text-[10px] text-zinc-400'>
                                      {t`Shared with you`}
                                    </span>
                                  )}
                                  {(tile.width > 1 || tile.height > 1) && (
                                    <span className='block text-[10px] text-zinc-400'>
                                      {tile.width} × {tile.height}
                                    </span>
                                  )}
                                </span>
                              </button>
                              {tile.createdBy === auth?.user.id && (
                                <>
                                  <Button
                                    aria-label={t`Share ${tile.name}`}
                                    onClick={() => setSharingTile(tile)}
                                    size='icon'
                                    type='button'
                                    variant='ghost'
                                    className='absolute top-3 right-3'>
                                    <Share2 />
                                  </Button>
                                  <div className='col-span-2 flex items-center justify-around'>
                                    <Button
                                      aria-label={t`Edit ${tile.name}`}
                                      onClick={() => edit(tile)}
                                      size='icon'
                                      type='button'
                                      variant='ghost'>
                                      <Pencil />
                                    </Button>
                                    <Button
                                      aria-label={t`Delete ${tile.name}`}
                                      onClick={() => setDeletingId(tile.id)}
                                      size='icon'
                                      type='button'
                                      variant='ghost'
                                      className='text-rose-400 hover:text-rose-500'>
                                      <Trash2 />
                                    </Button>
                                  </div>
                                </>
                              )}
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
        {t`Select a tile, then click or drag on the map to paint. Complex tiles are placed with a single click.`}
      </div>
      {complexOpen && (
        <ComplexTileManager
          tile={editingComplexTile ?? undefined}
          onClose={() => {
            setComplexOpen(false);
            setEditingComplexTile(null);
          }}
          onSaved={async (tile) => {
            await onComplexTileCreated(tile);
            onSelectTile(tile);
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
