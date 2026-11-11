import { useLingui } from '@lingui/react/macro';
import { useSelector } from '@tanstack/react-form';
import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { Library } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { AssetPickerDialog } from '@/components/asset-picker-dialog';
import BlockerDialog from '@/components/blocker-dialog';
import Dropzone from '@/components/dropzone';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  tileDefinitionFormSchema,
  type TileDefinition,
  type TileDefinitionInsert,
} from '@/db/schemas/tile-definition/validation';
import { useObjectUrl } from '@/hooks/use-object-url';
import { useUnsavedChangesBlocker } from '@/hooks/use-unsaved-changes-blocker';
import { useAppForm } from '@/utils/form';
import { imageFileExtensions } from '@/utils/image-upload';

type TileForm = {
  name: string;
  character: string;
  assetId: string | null;
  category: string;
  color: string;
  previewUrl: string | null;
  previewFile?: File;
};

export function TileEditorDialog({
  tile,
  tiles,
  onCreateTile,
  onUpdateTile,
  onUploadTileAsset,
  onSelectTileAsset,
  onCreated,
  onClose,
}: {
  tile: TileDefinition | null;
  tiles: TileDefinition[];
  onCreateTile: (tile: TileDefinitionInsert) => Promise<TileDefinition>;
  onUpdateTile: (
    tile: TileDefinitionInsert & { id: string }
  ) => Promise<TileDefinition>;
  onUploadTileAsset?: (file: File) => Promise<{ id: string }>;
  onSelectTileAsset?: (assetId: string) => void;
  onCreated: (tile: TileDefinition) => void;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const { trpc } = useRouteContext({ from: '/_protected' });
  const categoryTiles = useQuery(
    trpc.tileDefinition.list.queryOptions(undefined, {
      staleTime: 0,
      refetchOnMount: 'always',
    })
  );
  const [uploading, setUploading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const form = useAppForm({
    defaultValues: {
      name: tile?.name ?? '',
      character: tile?.character ?? '',
      assetId: tile?.assetId ?? null,
      category: tile?.category ?? '',
      color: tile?.color ?? '#4f8f5d',
      previewUrl: tile?.previewUrl ?? null,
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
        const saved = tile?.id
          ? await onUpdateTile({ ...payload, id: tile?.id })
          : await onCreateTile(payload);
        if (!tile?.id) onCreated(saved);
        onClose();
      } catch {
        // The editor reports the mutation error and leaves the form open.
      }
    },
  });
  const values = useSelector(form.store, (state) => state.values);
  const saving = useSelector(form.store, (state) => state.isSubmitting);
  const {
    blockerOpen,
    requestClose,
    cancel: cancelBlocker,
    confirm: confirmBlocker,
  } = useUnsavedChangesBlocker(() => form.state.isDirty, onClose);
  const uploadedPreviewUrl = useObjectUrl(values.previewFile);
  const formPreviewUrl = values.previewFile
    ? uploadedPreviewUrl
    : values.previewUrl;
  const complexAssetIds = useMemo(
    () =>
      new Set(
        tiles
          .filter((t) => t.isComplex && t.assetId)
          .map((t) => t.assetId as string)
      ),
    [tiles]
  );
  const canSave =
    !!values.name.trim() &&
    !!values.category.trim() &&
    (!!values.character || !!values.assetId) &&
    !saving &&
    !uploading;
  const handleFileChange = async (file: File) => {
    if (!onUploadTileAsset) return;
    setUploading(true);
    try {
      const uploaded = await onUploadTileAsset(file);
      form.setFieldValue('assetId', uploaded.id);
      form.setFieldValue('previewUrl', null);
      form.setFieldValue('previewFile', file);
    } catch (error) {
      toast.error(t`Failed to upload texture`, {
        description: Error.isError(error) ? error.message : undefined,
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <Dialog
        open
        onOpenChange={(open) => {
          if (saving || uploading) return;
          if (!open) requestClose();
        }}>
        <DialogContent
          className='max-h-[90svh]'
          showCloseButton={!saving && !uploading}>
          <DialogHeader>
            <DialogTitle>{tile ? t`Edit tile` : t`Create tile`}</DialogTitle>
            <DialogDescription>{t`Choose a texture or character and a category for your tile.`}</DialogDescription>
          </DialogHeader>
          <form.Form
            form={form}
            className='space-y-4'
            submitDisabled={uploading}>
            <fieldset disabled={saving || uploading} className='space-y-4'>
              <form.AppField name='name'>
                {({ TextField }) => (
                  <TextField
                    autoFocus
                    maxLength={40}
                    label={t`Tile name`}
                    placeholder={t`Tile name`}
                    aria-label={t`Tile name`}
                  />
                )}
              </form.AppField>
              <form.AppField name='category'>
                {({ TextField }) => (
                  <TextField
                    maxLength={32}
                    label={t`Category`}
                    list={`${form.formId}-categories`}
                    autoComplete='off'
                    placeholder={t`Category`}
                    aria-label={t`Category`}
                  />
                )}
              </form.AppField>
              <div className='grid gap-3 sm:grid-cols-2'>
                <form.AppField name='character'>
                  {(field) => (
                    <field.TextField
                      label={t`Tile character`}
                      aria-label={t`Tile character`}
                      className='text-center text-lg'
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
                <form.AppField name='color'>
                  {({ TextField }) => (
                    <TextField
                      label={t`Tile color`}
                      aria-label={t`Tile color`}
                      className='p-1'
                      type='color'
                    />
                  )}
                </form.AppField>
              </div>
              <datalist id={`${form.formId}-categories`}>
                {[
                  ...new Set(
                    (categoryTiles.isSuccess && !categoryTiles.isFetching
                      ? categoryTiles.data
                      : []
                    ).map((tile) => tile.category)
                  ),
                ]
                  .sort()
                  .map((category) => (
                    <option key={category} value={category} />
                  ))}
              </datalist>
              <div className='grid gap-4'>
                <div className='grid gap-1.5'>
                  <span className='text-sm font-medium'>{t`Texture`}</span>
                  {formPreviewUrl && (
                    <img
                      src={formPreviewUrl}
                      alt=''
                      className='size-16 rounded-md border object-contain'
                    />
                  )}
                  <Dropzone
                    compact
                    allowed={imageFileExtensions}
                    disabled={uploading || !onUploadTileAsset}
                    handleOnDrop={async (files) => {
                      if (!files) return;
                      const file = Array.from(files)[0];
                      if (file) await handleFileChange(file);
                    }}
                  />
                </div>
                {onSelectTileAsset && (
                  <Button
                    size='sm'
                    type='button'
                    variant='outline'
                    onClick={() => setPickerOpen(true)}>
                    <Library className='size-4' />
                    {t`Choose from library`}
                  </Button>
                )}
                {values.assetId && (
                  <Button
                    size='sm'
                    type='button'
                    variant='ghost'
                    className='text-destructive hover:text-destructive'
                    onClick={() => {
                      form.setFieldValue('assetId', null);
                      form.setFieldValue('previewUrl', null);
                      form.setFieldValue('previewFile', undefined);
                    }}>
                    {t`Remove texture`}
                  </Button>
                )}
                {uploading && (
                  <span className='text-sm text-muted-foreground'>
                    {t`Uploading…`}
                  </span>
                )}
              </div>
              <div className='flex justify-end gap-2'>
                <Button
                  onClick={() => requestClose()}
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
        </DialogContent>
      </Dialog>
      <BlockerDialog
        open={blockerOpen}
        onCancel={cancelBlocker}
        onProceed={confirmBlocker}
        title={t`Discard unsaved changes?`}
        confirmLabel={t`Discard changes`}
        destructive
      />
      {onSelectTileAsset && (
        <AssetPickerDialog
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          folder='tiles'
          title={t`Choose a tile texture`}
          excludeIds={complexAssetIds}
          onSelect={({ id, url }) => {
            form.setFieldValue('assetId', id);
            form.setFieldValue('previewUrl', url || null);
            form.setFieldValue('previewFile', undefined);
            onSelectTileAsset(id);
          }}
        />
      )}
    </>
  );
}
