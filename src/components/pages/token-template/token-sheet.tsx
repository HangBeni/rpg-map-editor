import { useLingui } from '@lingui/react/macro';
import { revalidateLogic } from '@tanstack/form-core';
import { useSelector } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import {
  Link,
  useBlocker,
  useNavigate,
  useRouteContext,
} from '@tanstack/react-router';
import { ArrowLeft, CopyPlus, RotateCcw, Save, LibraryBig } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
import {
  MetadataSectionTabs,
  type TokenSheetView,
} from '@/components/pages/token-template/metadata-section-tabs';
import { BasicInfoSection } from '@/components/pages/token-template/token-sheet-basic-info';
import { Button } from '@/components/ui/button';
import { useSidebar } from '@/components/ui/sidebar';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';
import {
  getTokenTemplateFormValues,
  tokenTemplateFormSchema,
} from '@/db/schemas/token-template/validation';
import { useObjectUrl } from '@/hooks/use-object-url';
import { uploadAsset } from '@/server/upload-asset';
import { cn } from '@/utils';
import { useAppForm } from '@/utils/form';
import { compressImage, trimTransparentImage } from '@/utils/image-upload';
import { tokenTypeAccentClasses } from '@/utils/token-sheet-styles';

export {
  IconPresetField,
  TokenSizeField,
} from '@/components/pages/token-template/token-sheet-basic-info';

interface TokenSheetProps {
  tokenTemplate?: TokenTemplateWithAsset;
}
export default function TokenSheet({ tokenTemplate }: TokenSheetProps) {
  const { t, i18n } = useLingui();
  const { trpc, queryClient } = useRouteContext({
    from: '/_protected/token/$id',
  });
  const { isMobile, open, openMobile, toggleSidebar } = useSidebar();
  const navigate = useNavigate({
    from: '/token/$id',
  });
  const [activeSection, setActiveSection] =
    useState<TokenSheetView>('overview');
  const [uploadedIcon, setUploadedIcon] = useState<{
    id: string;
    file: File;
  } | null>(null);
  const uploadedIconUrl = useObjectUrl(uploadedIcon?.file);
  const [uploading, setUploading] = useState(false);
  const defaultValues = useMemo(
    () => getTokenTemplateFormValues(tokenTemplate),
    [tokenTemplate]
  );
  const { mutateAsync: upsertTemplate } = useMutation(
    trpc.tokenTemplate.upsert.mutationOptions()
  );
  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: 'submit',
      modeAfterSubmission: 'change',
    }),
    validators: {
      onDynamic: tokenTemplateFormSchema,
    },
    onSubmit: async ({ value }) => {
      if ((value.id && form.state.isDefaultValue) || uploading) return;
      try {
        const saved = await upsertTemplate(value);
        form.reset({ ...value, id: saved.id });
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: trpc.tokenTemplate.getById.queryKey({ id: saved.id }),
          }),
          queryClient.invalidateQueries({
            queryKey: trpc.tokenTemplate.list.queryKey(),
          }),
        ]);
        await navigate({
          to: '/token/$id',
          params: { id: saved.id },
          replace: true,
        });
        toast.success(t`Token template saved`);
      } catch (error) {
        toast.error(t`Error during action`, {
          description: Error.isError(error) ? error.message : undefined,
        });
      }
    },
  });
  const isDirty = useSelector(form.store, (state) => !state.isDefaultValue);
  const { proceed, reset, status } = useBlocker({
    shouldBlockFn: () => !form.state.isDefaultValue,
    enableBeforeUnload: isDirty,
    withResolver: true,
  });
  const handleIconUpload = async (file: File) => {
    if (uploading || form.state.isSubmitting) return;
    setUploading(true);
    try {
      const data = new FormData();
      data.set('file', await compressImage(await trimTransparentImage(file)));
      const uploaded = await uploadAsset({ data });
      setUploadedIcon({ id: uploaded.id, file });
      form.setFieldValue('iconAssetId', uploaded.id);
    } catch (error) {
      toast.error(t`Error during action`, {
        description: Error.isError(error) ? error.message : undefined,
      });
    } finally {
      setUploading(false);
    }
  };

  const submissionAttempts = form.state.submissionAttempts;
  // Revalidate the form after a locale change if it was already submitted,
  // so the error messages update to the new language.
  useEffect(() => {
    if (submissionAttempts) {
      form.validate('submit');
    }
  }, [form, i18n.locale, submissionAttempts]);
  return (
    <>
      <form.Form
        form={form}
        submitDisabled={uploading}
        className='pxl-folio @container flex min-h-[calc(100svh-3.5rem)] min-w-0 flex-col bg-muted font-folio-body text-folio-ink [--folio-accent:var(--foreground)]'
        noValidate>
        <form.Subscribe
          selector={(state) =>
            [state.values.metadata.type, state.isSubmitting] as const
          }>
          {([tokenType, submitting]) => (
            <fieldset
              disabled={uploading || submitting}
              className={cn('contents', tokenTypeAccentClasses)}
              data-token-type={tokenType}>
              <header className='flex flex-wrap items-center justify-between gap-3 border-b border-border bg-background py-3 pr-4 text-foreground'>
                <div className='flex min-w-0 items-center gap-2'>
                  <Button
                    type='button'
                    variant='ghost'
                    size='icon'
                    onClick={toggleSidebar}
                    aria-label={t`Browse sheets`}
                    aria-expanded={isMobile ? openMobile : open}
                    title={t`Browse sheets`}
                    className='pxl-sheet-toggle size-11 shrink-0'>
                    <LibraryBig />
                  </Button>
                  <Button asChild variant='ghost'>
                    <Link to='/dashboard'>
                      <ArrowLeft />
                      {t`Back to dashboard`}
                    </Link>
                  </Button>
                </div>
                <form.Subscribe
                  selector={(state) =>
                    [state.values.id, state.isDefaultValue] as const
                  }>
                  {([id]) => (
                    <div className='flex flex-wrap items-center gap-2'>
                      <Button
                        type='button'
                        variant='ghost'
                        disabled={!id}
                        onClick={() => {
                          form.setFieldValue('id', undefined);
                          form.setFieldValue(
                            'name',
                            t`${form.state.values.name} Variant`
                          );
                        }}>
                        <CopyPlus />
                        {t`Clone sheet`}
                      </Button>
                    </div>
                  )}
                </form.Subscribe>
              </header>
              <main
                className='mx-auto w-full max-w-360 flex-1 p-4 @min-[58rem]:p-6'
                data-token-type={tokenType}>
                <form.Subscribe
                  selector={(state) =>
                    [state.values.iconAssetId, state.values.id] as const
                  }>
                  {([iconAssetId, templateId]) => (
                    <BasicInfoSection
                      assetPreview={
                        uploadedIcon && iconAssetId === uploadedIcon.id
                          ? (uploadedIconUrl ?? null)
                          : iconAssetId === tokenTemplate?.iconAsset?.id
                            ? (tokenTemplate?.iconAsset?.url ?? null)
                            : null
                      }
                      form={form}
                      onCrop={
                        iconAssetId && templateId
                          ? () =>
                              navigate({
                                to: '/asset/$id',
                                params: { id: iconAssetId },
                                search: {
                                  template: templateId,
                                },
                              })
                          : undefined
                      }
                      onUpload={handleIconUpload}
                      uploading={uploading}
                    />
                  )}
                </form.Subscribe>
                <MetadataSectionTabs
                  activeSection={activeSection}
                  setActiveSection={setActiveSection}
                  form={form}
                />
              </main>
              <footer className='sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-foreground'>
                <form.Subscribe
                  selector={(state) =>
                    [
                      state.values.id,
                      state.isDefaultValue,
                      state.isSubmitting,
                      state.isValid,
                    ] as const
                  }>
                  {([id, unchanged, saving, valid]) => (
                    <>
                      <p
                        role='status'
                        className='min-w-0 text-xs text-muted-foreground'>
                        {uploading
                          ? t`Uploading…`
                          : saving
                            ? t`Saving…`
                            : !valid && form.state.submissionAttempts > 0
                              ? t`Check the highlighted fields`
                              : !id
                                ? t`Unsaved sheet`
                                : unchanged
                                  ? t`All changes saved`
                                  : t`Unsaved changes`}
                      </p>
                      <div className='flex flex-wrap items-center gap-2'>
                        <Button
                          type='button'
                          variant='ghost'
                          disabled={unchanged || saving}
                          onClick={() => form.reset()}>
                          <RotateCcw />
                          {t`Reset`}
                        </Button>
                        <form.SubmitButton
                          disabled={(!!id && unchanged) || saving || uploading}>
                          <Save />
                          {t`Save sheet`}
                        </form.SubmitButton>
                      </div>
                    </>
                  )}
                </form.Subscribe>
              </footer>
            </fieldset>
          )}
        </form.Subscribe>
      </form.Form>
      <BlockerDialog
        open={status === 'blocked'}
        onCancel={() => reset?.()}
        onProceed={() => proceed?.()}
      />
    </>
  );
}
