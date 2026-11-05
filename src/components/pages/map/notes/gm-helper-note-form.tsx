import { useLingui } from '@lingui/react/macro';
import { useSelector } from '@tanstack/react-form';
import { FileUp } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';

import { FileField } from '@/components/fields/file-field';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import {
  gmHelperNoteFormSchema,
  type GmHelperNote,
} from '@/db/schemas/gm-helper-note/validation';
import { useObjectUrl } from '@/hooks/use-object-url';
import { withForm } from '@/utils/form';
import { getGmHelperNoteFormDefaults } from '@/utils/gm-helper-note';
import { imageFileExtensions } from '@/utils/image-upload';

import { GmHelperAssetPicker } from './gm-helper-asset-picker';
import { GmHelperTextPicker } from './gm-helper-text-picker';

export const GmHelperNoteForm = withForm({
  defaultValues: getGmHelperNoteFormDefaults(),
  validators: { onSubmit: gmHelperNoteFormSchema },
  props: {} as {
    note: GmHelperNote | null;
    pending: boolean;
    discardUpload: () => Promise<void>;
    cancelEdit: () => void;
    mediaSource: string | undefined;
    images: { altText: string | null; url: string | null }[] | undefined;
  },
  render: function GmHelperNoteForm({
    form,
    note,
    pending,
    discardUpload,
    cancelEdit,
    mediaSource,
    images,
  }) {
    const { t } = useLingui();
    const { kind, files, assetId, imageAssetIds } = useSelector(
      form.store,
      (state) => state.values
    );
    const fileInputRef = React.useRef<HTMLInputElement>(null);
    const [pickerOpen, setPickerOpen] = React.useState(false);
    const [assetPickerOpen, setAssetPickerOpen] = React.useState(false);
    const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      if (file.size > 1024 * 1024) {
        toast.error(t`That file is too large (max 1 MB).`);
        return;
      }
      try {
        const content = await file.text();
        if (content.length > 50000) {
          toast.error(t`That file is too long (max 50,000 characters).`);
          return;
        }
        form.setFieldValue('textBody', content);
      } catch {
        toast.error(t`Could not read that file.`);
      }
    };
    return (
      <form.Form
        form={form}
        className='flex min-h-0 flex-1 flex-col gap-5'
        submitDisabled={pending}>
        <fieldset
          disabled={pending}
          className='grid gap-4 overflow-y-auto pr-1 pl-2'>
          <form.AppField name='name'>
            {({ TextField }) => (
              <TextField label={t`Name`} autoFocus maxLength={120} />
            )}
          </form.AppField>
          <form.AppField name='description'>
            {({ TextareaField }) => (
              <TextareaField
                label={t`GM description (optional)`}
                required={false}
                rows={2}
                maxLength={2000}
              />
            )}
          </form.AppField>
          {!note && (
            <form.AppField name='kind'>
              {({ SelectField }) => (
                <SelectField
                  label={t`Content type`}
                  placeholder={t`Content type`}
                  items={[
                    { value: 'text', label: t`Text` },
                    { value: 'image', label: t`Picture` },
                    { value: 'audio', label: t`Audio` },
                  ]}
                  onValueChange={() => {
                    void discardUpload();
                    form.setFieldValue('files', null);
                  }}
                />
              )}
            </form.AppField>
          )}
          {kind === 'text' ? (
            <div className='grid gap-2'>
              <div className='flex items-center justify-between gap-2'>
                <p className='text-xs text-folio-muted'>
                  {t`Write markdown, import a file, or use a saved note.`}
                </p>
                <div className='flex gap-2'>
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    onClick={() => setPickerOpen(true)}>
                    {t`Use saved`}
                  </Button>
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    onClick={() => fileInputRef.current?.click()}>
                    <FileUp />
                    {t`Import file`}
                  </Button>
                </div>
                <input
                  ref={fileInputRef}
                  type='file'
                  accept='.md,.markdown,.txt,text/markdown,text/plain'
                  className='hidden'
                  onChange={handleImportFile}
                />
              </div>
              <form.AppField name='textBody'>
                {({ MarkdownField }) => (
                  <MarkdownField
                    label={t`Text`}
                    maxLength={50000}
                    className='min-h-48'
                  />
                )}
              </form.AppField>
              <GmHelperTextPicker
                open={pickerOpen}
                onOpenChange={setPickerOpen}
                onSelect={(text) => form.setFieldValue('textBody', text)}
              />
            </div>
          ) : (
            <div className='grid gap-3'>
              <div className='grid gap-2'>
                <div className='flex items-center justify-between gap-2'>
                  <p className='text-xs text-folio-muted'>
                    {kind === 'image'
                      ? t`JPEG, PNG or WebP · up to 8 MB each · max 50 pictures`
                      : t`MP3 or WAV · up to 16 MB`}
                  </p>
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    onClick={() => setAssetPickerOpen(true)}>
                    {t`Use saved`}
                  </Button>
                </div>
                <form.AppField name='files'>
                  {(field) => (
                    <FileField
                      label={
                        kind === 'image' ? t`Picture files` : t`Audio file`
                      }
                      allowed={
                        kind === 'image'
                          ? imageFileExtensions
                          : ['.mp3', '.wav']
                      }
                      multiple={kind === 'image'}
                      value={field.state.value ?? []}
                      onChange={(files) => {
                        void discardUpload();
                        field.handleChange(files.length ? files : null);
                      }}
                    />
                  )}
                </form.AppField>
                {files && files.length > 0 ? (
                  <p className='text-xs text-folio-muted'>
                    {files.length} {t`file(s)`} · {t`Uploads when saved`}
                  </p>
                ) : kind === 'image' && imageAssetIds.length > 0 ? (
                  <p className='text-xs text-folio-muted'>
                    {imageAssetIds.length}{' '}
                    {imageAssetIds.length === 1
                      ? t`saved picture`
                      : t`saved pictures`}
                    {t`selected`}
                  </p>
                ) : kind === 'audio' && assetId ? (
                  <p className='text-xs text-folio-muted'>
                    {t`Saved audio selected`}
                  </p>
                ) : (
                  note && (
                    <p className='text-xs text-folio-muted'>
                      {kind === 'image' && images
                        ? `${images.length} ${images.length === 1 ? t`picture` : t`pictures`} · `
                        : ''}
                      {t`Leave the file empty to keep the current media.`}
                    </p>
                  )
                )}
              </div>
              {kind === 'image' && (
                <form.AppField name='altText'>
                  {({ TextareaField }) => (
                    <TextareaField
                      label={t`Player-safe alt text`}
                      required={false}
                      maxLength={300}
                    />
                  )}
                </form.AppField>
              )}
              {kind === 'image' && files && files.length > 0 ? (
                <div className='grid grid-cols-3 gap-2'>
                  {files.map((f, i) => (
                    <FileImagePreview
                      key={i}
                      file={f}
                      alt={f.name}
                      className='h-20 w-full rounded object-cover'
                    />
                  ))}
                </div>
              ) : kind === 'audio' && files?.[0] ? (
                <audio
                  aria-label={t`Audio preview for GM`}
                  controls
                  className='h-fit w-full'
                  src={mediaSource}
                />
              ) : kind === 'image' && images && images.length > 0 ? (
                <div className='grid grid-cols-3 gap-2'>
                  {images.map((img, i) => (
                    <img
                      key={i}
                      alt={img.altText ?? ''}
                      className='h-20 w-full rounded object-cover'
                      src={img.url ?? undefined}
                    />
                  ))}
                </div>
              ) : mediaSource && kind === 'audio' ? (
                <audio
                  aria-label={t`Audio preview for GM`}
                  controls
                  className='h-fit w-full'
                  src={mediaSource}
                />
              ) : null}
              <GmHelperAssetPicker
                type={kind === 'image' ? 'image' : 'audio'}
                open={assetPickerOpen}
                onOpenChange={setAssetPickerOpen}
                selectedIds={
                  kind === 'image'
                    ? imageAssetIds
                    : assetId
                      ? [assetId]
                      : []
                }
                onSelect={(ids) => {
                  if (kind === 'image') {
                    form.setFieldValue('imageAssetIds', ids);
                  } else {
                    form.setFieldValue('assetId', ids[0] ?? null);
                  }
                }}
              />
            </div>
          )}
        </fieldset>
        <DialogFooter className='shrink-0'>
          <Button
            disabled={pending}
            type='button'
            variant='outline'
            onClick={cancelEdit}>{t`Cancel`}</Button>
          <form.SubmitButton disabled={pending}>
            {pending ? t`Saving…` : t`Save note`}
          </form.SubmitButton>
        </DialogFooter>
      </form.Form>
    );
  },
});

function FileImagePreview({
  file,
  ...props
}: { file: File } & React.ComponentProps<'img'>) {
  const src = useObjectUrl(file);
  return <img {...props} src={src} />;
}
