import { useLingui } from '@lingui/react/macro';
import { revalidateLogic } from '@tanstack/form-core';
import { useSelector } from '@tanstack/react-form';
import { useHotkey } from '@tanstack/react-hotkeys';
import { useMutation } from '@tanstack/react-query';
import {
  useBlocker,
  useNavigate,
  useRouteContext,
} from '@tanstack/react-router';
import {
  CopyPlus,
  Globe2,
  Images,
  Minus,
  Plus,
  RotateCcw,
  Save,
  LibraryBig,
} from 'lucide-react';
import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
import {
  MetadataSectionTabs,
  type TokenSheetView,
  type TokenMetadataFormApi,
} from '@/components/pages/token-template/metadata-section-tabs';
import { TypeSelect } from '@/components/pages/token-template/type-select';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import {
  tokenTypeAccentClasses,
  tokenTypeBadgeClasses,
  tokenTypeHoverBorderClasses,
  tokenTypeSelectedClasses,
} from '@/utils/token-sheet-styles';
import { iconPresets } from '@/utils/token-template';

import { PlaceTokenDialog } from './place-token-dialog';

interface TokenSheetProps {
  tokenTemplate?: TokenTemplateWithAsset;
}
type TokenTemplateFormApi = TokenMetadataFormApi;
export default function TokenSheet({ tokenTemplate }: TokenSheetProps) {
  const { t, i18n } = useLingui();
  const { trpc, queryClient } = useRouteContext({
    from: '/_protected/token/$id',
  });
  const { toggleSidebar } = useSidebar();
  const navigate = useNavigate({
    from: '/token/$id',
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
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
          description: error instanceof Error ? error.message : undefined,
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
  useHotkey(
    'Mod+S',
    () => {
      if (
        (form.state.values.id && form.state.isDefaultValue) ||
        form.state.isSubmitting ||
        uploading
      )
        return;
      form.handleSubmit();
    },
    {
      requireReset: true,
    }
  );
  const handleIconUpload = async (file: File) => {
    if (uploading || form.state.isSubmitting) return;
    setUploading(true);
    try {
      const data = new FormData();
      data.set('file', file);
      const uploaded = await uploadAsset({ data });
      setUploadedIcon({ id: uploaded.id, file });
      form.setFieldValue('iconAssetId', uploaded.id);
    } catch (error) {
      toast.error(t`Error during action`, {
        description: error instanceof Error ? error.message : undefined,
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
      <form
        className='character-folio folio-editor group/folio @container flex min-h-[calc(100svh-3.5rem)] min-w-0 flex-col bg-muted font-folio-body text-folio-ink [--folio-accent:var(--foreground)]'
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          form.handleSubmit();
        }}
        noValidate>
        <form.AppForm>
          <form.Subscribe
            selector={(state) =>
              [state.values.metadata.type, state.isSubmitting] as const
            }>
            {([tokenType, submitting]) => (
              <fieldset
                disabled={uploading || submitting}
                className={cn('contents', tokenTypeAccentClasses)}
                data-token-type={tokenType}>
                <header className='folio-toolbar flex flex-wrap items-center justify-between gap-3 border-b border-border bg-background px-4 py-3 text-foreground'>
                  <div className='flex min-w-0 items-center gap-2'>
                    <Button
                      type='button'
                      variant='ghost'
                      onClick={toggleSidebar}
                      aria-label={t`Browse sheets`}>
                      <LibraryBig />
                      <span className='hidden sm:inline'>{t`Sheets`}</span>
                    </Button>
                    <span className='text-sm text-muted-foreground'>{t`Token template`}</span>
                  </div>
                  <form.Subscribe
                    selector={(state) =>
                      [state.values.id, state.isDefaultValue] as const
                    }>
                    {([id, unchanged]) => (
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
                        <PlaceTokenDialog
                          templateId={id}
                          disabled={!unchanged || uploading || submitting}
                        />
                      </div>
                    )}
                  </form.Subscribe>
                </header>
                <main
                  className='folio-page mx-auto w-full max-w-360 flex-1 p-4 @min-[58rem]:p-6'
                  data-token-type={tokenType}>
                  <form.Subscribe
                    selector={(state) => state.values.iconAssetId}>
                    {(iconAssetId) => (
                      <BasicInfoSection
                        assetPreview={
                          uploadedIcon && iconAssetId === uploadedIcon.id
                            ? (uploadedIconUrl ?? null)
                            : iconAssetId === tokenTemplate?.iconAsset?.id
                              ? (tokenTemplate?.iconAsset?.url ?? null)
                              : null
                        }
                        fileInputRef={fileInputRef}
                        form={form}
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
                <footer className='folio-savebar sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-foreground'>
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
                            disabled={
                              (!!id && unchanged) || saving || uploading
                            }>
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
        </form.AppForm>
      </form>
      <BlockerDialog
        open={status === 'blocked'}
        onCancel={() => reset?.()}
        onProceed={() => proceed?.()}
      />
    </>
  );
}

function BasicInfoSection({
  assetPreview,
  fileInputRef,
  form,
  onUpload,
  uploading,
}: {
  assetPreview: string | null;
  fileInputRef: RefObject<HTMLInputElement | null>;
  form: TokenTemplateFormApi;
  onUpload: (file: File) => Promise<void>;
  uploading: boolean;
}) {
  const { t } = useLingui();
  return (
    <form.Subscribe selector={(state) => state.values.metadata.type}>
      {(tokenType) => (
        <section
          className='folio-identity grid grid-cols-[minmax(0,1fr)] gap-6 rounded-folio-panel border border-t-[3px] border-folio-rule border-t-(--folio-accent) bg-folio-paper p-4 text-folio-ink @lg:grid-cols-[10rem_minmax(0,1fr)] @lg:p-6 @min-[58rem]:grid-cols-[11rem_minmax(0,1fr)]'
          aria-label={t`Identity`}>
          <div className='folio-portrait-column grid w-full max-w-52 min-w-0 gap-3 justify-self-center'>
            <IconPresetField
              assetPreview={assetPreview}
              fileInputRef={fileInputRef}
              form={form}
              onUpload={onUpload}
              uploading={uploading}
              tokenType={tokenType}
            />
            <TokenSizeField form={form} assetPreview={assetPreview} />
          </div>
          <div className='folio-identity-fields grid min-w-0 content-start gap-4'>
            <h1 className='sr-only'>{t`Character sheet`}</h1>
            <div className='folio-record-fields grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 @lg:grid-cols-3'>
              <form.AppField name='name'>
                {({ TextField }) => (
                  <TextField
                    aria-label={t`Name`}
                    label={t`Name`}
                    placeholder={t`New Template`}
                  />
                )}
              </form.AppField>
              <div className='grid content-start gap-2'>
                <Label>{t`Type`}</Label>
                <form.AppField name='metadata.type'>
                  {(field) => (
                    <TypeSelect
                      type={field.state.value}
                      onChange={field.handleChange}
                    />
                  )}
                </form.AppField>
              </div>
              <form.AppField name='metadata.stepCount'>
                {({ NumberField }) => (
                  <NumberField
                    aria-label={t`Movement`}
                    label={t`Movement`}
                    placeholder='—'
                    optional
                  />
                )}
              </form.AppField>
            </div>
            <form.AppField name='description'>
              {({ TextareaField }) => (
                <TextareaField
                  aria-label={t`Description`}
                  label={t`Description`}
                  className='min-h-20'
                  optional
                  placeholder={t`Appearance, role, and background…`}
                />
              )}
            </form.AppField>
            <PublicField form={form} tokenType={tokenType} />
          </div>
        </section>
      )}
    </form.Subscribe>
  );
}
function TokenSizeField({
  form,
  assetPreview,
}: {
  form: TokenTemplateFormApi;
  assetPreview: string | null;
}) {
  const { t } = useLingui();
  return (
    <form.AppField name='metadata.gridSize'>
      {(field) => {
        const size = field.state.value;
        // Both samples share a cell scale, even at the maximum 10x10 size.
        const cellSize = 128 / (size + 2);
        return (
          <div className='space-y-3'>
            <div className='flex items-center gap-2'>
              <Button
                type='button'
                variant='outline'
                size='icon'
                aria-label={t`Decrease token size`}
                disabled={size <= 1}
                onClick={() => field.handleChange(size - 1)}>
                <Minus />
              </Button>
              <Input
                type='number'
                min={1}
                max={10}
                step={1}
                aria-label={t`Token size (cells)`}
                className='text-center'
                value={size}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  const value = event.target.valueAsNumber;
                  if (Number.isInteger(value) && value >= 1 && value <= 10)
                    field.handleChange(value);
                }}
              />
              <Button
                type='button'
                variant='outline'
                size='icon'
                aria-label={t`Increase token size`}
                disabled={size >= 10}
                onClick={() => field.handleChange(size + 1)}>
                <Plus />
              </Button>
            </div>
            <form.Subscribe
              selector={(state) => state.values.metadata.iconPreset}>
              {(iconPreset) => (
                <div className='rounded-md border bg-background p-3'>
                  <div
                    className='flex items-end justify-center'
                    style={{ gap: cellSize }}>
                    {[size, 1].map((sampleSize, index) => (
                      <div
                        key={index}
                        className='grid justify-items-center gap-2'>
                        <div
                          className='relative border border-border'
                          style={{
                            width: cellSize * sampleSize,
                            height: cellSize * sampleSize,
                            backgroundImage:
                              'linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)',
                            backgroundSize: `${cellSize}px ${cellSize}px`,
                          }}>
                          <div
                            className='absolute flex items-center justify-center overflow-hidden rounded-full border border-primary bg-primary/10'
                            style={{
                              inset: cellSize * 0.1,
                              fontSize: cellSize * sampleSize * 0.3,
                            }}>
                            {assetPreview ? (
                              <img
                                src={assetPreview}
                                alt=''
                                className='size-full object-contain'
                              />
                            ) : (
                              (iconPresets.find(
                                (preset) => preset.id === iconPreset
                              )?.value ?? '?')
                            )}
                          </div>
                        </div>
                        <span className='text-[10px] whitespace-nowrap text-muted-foreground'>
                          {sampleSize} × {sampleSize}
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className='mt-2 text-center text-xs text-muted-foreground'>{t`Compared with a 1 × 1 token`}</p>
                </div>
              )}
            </form.Subscribe>
          </div>
        );
      }}
    </form.AppField>
  );
}

function IconPresetField({
  assetPreview,
  fileInputRef,
  form,
  onUpload,
  uploading,
  tokenType,
}: {
  assetPreview: string | null;
  fileInputRef: RefObject<HTMLInputElement | null>;
  form: TokenTemplateFormApi;
  onUpload: (file: File) => Promise<void>;
  uploading: boolean;
  tokenType: TokenTemplateFormApi['state']['values']['metadata']['type'];
}) {
  const { t } = useLingui();

  const clearAssetPreview = () => {
    form.setFieldValue('iconAssetId', null);
  };
  return (
    <div className='grid gap-3'>
      <Label className='text-xs text-muted-foreground'>{t`Icon`}</Label>
      <input
        accept='image/jpeg,image/png,image/webp'
        className='hidden'
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) await onUpload(file);
        }}
        ref={fileInputRef}
        type='file'
      />
      <Button
        data-token-type={tokenType}
        className={cn(
          'folio-portrait-upload flex aspect-square h-auto w-full flex-col gap-2 overflow-hidden rounded-full border-[3px] border-double border-folio-rule bg-folio-soft p-0 hover:bg-accent hover:text-foreground',
          tokenTypeHoverBorderClasses
        )}
        aria-label={t`Upload image`}
        onClick={() => fileInputRef.current?.click()}
        type='button'>
        {assetPreview ? (
          <img alt='' className='size-full object-cover' src={assetPreview} />
        ) : (
          <>
            <form.Subscribe
              selector={(state) => state.values.metadata.iconPreset}>
              {(iconPreset) => (
                <span className='text-5xl' aria-hidden='true'>
                  {iconPresets.find((preset) => preset.id === iconPreset)
                    ?.value ?? iconPresets[0].value}
                </span>
              )}
            </form.Subscribe>
            <span className='text-xs'>
              {uploading ? t`Uploading…` : t`Upload image`}
            </span>
          </>
        )}
      </Button>
      <form.AppField name='metadata.iconPreset'>
        {(iconPresetField) => (
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type='button' variant='outline'>
                  <Images />
                  {t`Choose icon`}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className='grid grid-cols-4 gap-1'>
                {iconPresets.map((preset) => (
                  <DropdownMenuItem
                    aria-label={t`Select icon preset`}
                    data-token-type={tokenType}
                    className={cn(
                      'p-4',
                      preset.id === iconPresetField.state.value &&
                        tokenTypeSelectedClasses
                    )}
                    key={preset.id}
                    onClick={() => {
                      iconPresetField.handleChange(preset.id);
                      clearAssetPreview();
                    }}>
                    {preset.value}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </form.AppField>
    </div>
  );
}
function PublicField({
  form,
  tokenType,
}: {
  form: TokenTemplateFormApi;
  tokenType: TokenTemplateFormApi['state']['values']['metadata']['type'];
}) {
  const { t } = useLingui();

  return (
    <form.AppField name='public'>
      {({ CheckboxField, state }) => (
        <div className='border-t pt-3'>
          <div className='flex items-start gap-3'>
            <div
              data-token-type={tokenType}
              className={cn(
                'flex size-8 shrink-0 items-center justify-center rounded-full',
                state.value
                  ? tokenTypeBadgeClasses
                  : 'bg-muted text-muted-foreground'
              )}>
              <Globe2 className='size-4' />
            </div>
            <div className='grid gap-1.5'>
              <CheckboxField label={t`Public`} optional />
              <p className='text-xs leading-relaxed text-muted-foreground'>
                {t`Visible in public token template browsing.`}
              </p>
            </div>
          </div>
        </div>
      )}
    </form.AppField>
  );
}
