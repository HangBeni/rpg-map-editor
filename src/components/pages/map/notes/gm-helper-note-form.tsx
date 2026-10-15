import { useLingui } from '@lingui/react/macro';
import { useSelector } from '@tanstack/react-form';
import type * as React from 'react';

import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  gmHelperNoteFormSchema,
  type GmHelperNote,
} from '@/db/schemas/gm-helper-note/validation';
import { useObjectUrl } from '@/hooks/use-object-url';
import { withForm } from '@/utils/form';
import { getFieldErrorMessage } from '@/utils/form-errors';
import { getGmHelperNoteFormDefaults } from '@/utils/gm-helper-note';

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
    const { kind, files } = useSelector(form.store, (state) => state.values);
    return (
      <form.Form
        form={form}
        className='flex min-h-0 flex-1 flex-col gap-5'
        submitDisabled={pending}>
        <fieldset
          disabled={pending}
          className='grid gap-4 overflow-y-auto pr-1'>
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
            <form.AppField name='textBody'>
              {({ MarkdownField }) => (
                <MarkdownField
                  label={t`Text`}
                  maxLength={50000}
                  className='min-h-48'
                />
              )}
            </form.AppField>
          ) : (
            <div className='grid gap-3'>
              <div className='grid gap-2'>
                <form.AppField name='files'>
                  {(field) => {
                    const error = getFieldErrorMessage(field);
                    return (
                      <>
                        <Label htmlFor={field.name}>
                          {kind === 'image' ? t`Picture files` : t`Audio file`}
                        </Label>
                        <Input
                          id={field.name}
                          name={field.name}
                          type='file'
                          multiple={kind === 'image'}
                          aria-invalid={!!error}
                          accept={
                            kind === 'image'
                              ? 'image/jpeg,image/png,image/webp'
                              : '.mp3,.wav,audio/mpeg,audio/wav,audio/x-wav'
                          }
                          onBlur={field.handleBlur}
                          onChange={(event) => {
                            void discardUpload();
                            const selected = event.target.files;
                            field.handleChange(
                              kind === 'image'
                                ? selected
                                  ? Array.from(selected)
                                  : null
                                : selected?.[0]
                                  ? [selected[0]]
                                  : null
                            );
                          }}
                        />
                        {error && (
                          <p role='alert' className='text-sm text-destructive'>
                            {error}
                          </p>
                        )}
                      </>
                    );
                  }}
                </form.AppField>
                <p className='text-xs text-folio-muted'>
                  {kind === 'image'
                    ? t`JPEG, PNG or WebP · up to 8 MB each · max 50 pictures`
                    : t`MP3 or WAV · up to 16 MB`}
                </p>
                {files && files.length > 0 ? (
                  <p className='text-xs text-folio-muted'>
                    {files.length} {t`file(s)`} · {t`Uploads when saved`}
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
