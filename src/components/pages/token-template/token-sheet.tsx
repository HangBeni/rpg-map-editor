import { useLingui } from '@lingui/react/macro';
import { revalidateLogic } from '@tanstack/form-core';
import { useHotkey } from '@tanstack/react-hotkeys';
import { useMutation } from '@tanstack/react-query';
import { useNavigate, useRouteContext } from '@tanstack/react-router';
import {
  CircleDashed,
  CopyPlus,
  Globe2,
  Images,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Swords,
  Upload,
} from 'lucide-react';
import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import {
  MetadataSectionTabs,
  type TokenMetadataFormApi,
} from '@/components/pages/token-template/metadata-section-tabs';
import { TypeSelect } from '@/components/pages/token-template/type-select';
import { Badge } from '@/components/ui/badge';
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
import { uploadAsset } from '@/server/upload-asset';
import { cn } from '@/utils';
import { useAppForm } from '@/utils/form';
import {
  tokenTypeBadgeClasses,
  tokenTypeHoverBorderClasses,
  tokenTypePanelClasses,
  tokenTypeSelectedClasses,
} from '@/utils/token-sheet-styles';
import { iconPresets, type SheetSection } from '@/utils/token-template';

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
  const [activeSection, setActiveSection] = useState<SheetSection>('inventory');
  const [uploadedIcon, setUploadedIcon] = useState<{
    id: string;
    url: string;
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const defaultValues = useMemo(
    () => getTokenTemplateFormValues(tokenTemplate),
    [tokenTemplate]
  );
  const { mutateAsync: upsertTemplate } = useMutation(
    trpc.tokenTemplate.upsert.mutationOptions({
      onSuccess: async (saved) => {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: trpc.tokenTemplate.getById.queryKey({
              id: saved.id,
            }),
          }),
          queryClient.invalidateQueries({
            queryKey: trpc.tokenTemplate.list.queryKey(),
          }),
        ]);
        await navigate({
          to: '/token/$id',
          params: {
            id: saved.id,
          },
          replace: true,
        });
        toast.success(t`Token template saved`);
      },
    })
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
      if (form.state.isDefaultValue || uploading) return;
      try {
        await upsertTemplate(value);
        form.reset(value);
      } catch (error) {
        if (Error.isError(error)) {
          toast.error(t`Error during action`, {
            description: error.message,
          });
        }
      }
    },
  });
  useHotkey(
    'Mod+S',
    () => {
      if (form.state.isDefaultValue || form.state.isSubmitting || uploading)
        return;
      form.handleSubmit();
    },
    {
      requireReset: true,
    }
  );
  useEffect(() => {
    return () => {
      if (uploadedIcon) URL.revokeObjectURL(uploadedIcon.url);
    };
  }, [uploadedIcon]);

  const handleIconUpload = async (file: File) => {
    if (uploading || form.state.isSubmitting) return;
    setUploading(true);
    try {
      const data = new FormData();
      data.set('file', file);
      const uploaded = await uploadAsset({ data });
      setUploadedIcon({ id: uploaded.id, url: URL.createObjectURL(file) });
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
    <form
      className='flex min-h-svh flex-col bg-background text-foreground'
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        form.handleSubmit();
      }}
      noValidate>
      <form.AppForm>
        <fieldset disabled={uploading} className='contents'>
          <TokenSheetHeader form={form} toggleSidebar={toggleSidebar} />
          <main className='grid flex-1 gap-3 overflow-auto p-3 sm:p-4 lg:p-6'>
            <form.Subscribe selector={(state) => state.values.iconAssetId}>
              {(iconAssetId) => (
                <BasicInfoSection
                  assetPreview={
                    uploadedIcon && iconAssetId === uploadedIcon.id
                      ? uploadedIcon.url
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
        </fieldset>
      </form.AppForm>
    </form>
  );
}
function TokenSheetHeader({
  form,
  toggleSidebar,
}: {
  form: TokenTemplateFormApi;
  toggleSidebar: () => void;
}) {
  const { t } = useLingui();
  return (
    <header className='flex flex-col gap-3 border-b bg-background/95 py-3 sm:flex-row sm:items-center sm:justify-between'>
      <div className='flex items-center gap-2'>
        <Button type='button' variant='ghost' onClick={toggleSidebar}>
          <Swords />
        </Button>
        <form.Subscribe selector={(state) => state.values.id}>
          {(id) =>
            !id && (
              <Badge
                aria-label={t`Token template id is undefined`}
                className='h-7 border-amber-500/40 bg-amber-500/10 px-3 text-amber-800 dark:text-amber-200'
                variant='outline'>
                <CircleDashed className='size-4' />
                <span className='text-sm'>{t`Unsaved`}</span>
              </Badge>
            )
          }
        </form.Subscribe>
      </div>
      <div className='flex flex-wrap items-center justify-around gap-2'>
        <CreateVariantButton form={form} />
        <ResetButton form={form} />
        <SaveButton form={form} />
      </div>
    </header>
  );
}
function CreateVariantButton({ form }: { form: TokenTemplateFormApi }) {
  const { t } = useLingui();
  return (
    <form.Subscribe selector={(state) => state.values.id}>
      {(id) => (
        <form.Subscribe selector={(state) => state.values.name}>
          {(name) => (
            <Button
              className='w-full sm:w-auto'
              disabled={!id}
              onClick={() => {
                form.setFieldValue('id', undefined);
                form.setFieldValue(
                  'name',
                  name ? t`${name} Variant` : t`New Template Variant`
                );
                toast.info(t`Variant draft ready`);
              }}
              type='button'
              variant='outline'>
              <CopyPlus className='size-4' />
              {t`Create Variant`}
            </Button>
          )}
        </form.Subscribe>
      )}
    </form.Subscribe>
  );
}
function ResetButton({ form }: { form: TokenTemplateFormApi }) {
  const { t } = useLingui();

  return (
    <form.Subscribe selector={(state) => state.values.id}>
      {(id) => (
        <form.Subscribe selector={(state) => state.isDefaultValue}>
          {(isDefaultValue) => (
            <Button
              className='w-full sm:w-auto'
              type='button'
              variant='outline'
              onClick={() => form.reset()}
              disabled={isDefaultValue}>
              <RotateCcw />
              {id ? t`Reset form` : t`Reset to saved`}
            </Button>
          )}
        </form.Subscribe>
      )}
    </form.Subscribe>
  );
}
function SaveButton({ form }: { form: TokenTemplateFormApi }) {
  const { t } = useLingui();

  return (
    <form.Subscribe selector={(state) => state.isDefaultValue}>
      {(isDefaultValue) => (
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <form.SubmitButton
              className='w-full sm:w-auto'
              disabled={isDefaultValue || isSubmitting}>
              <Save className='size-4' />
              {t`Save`}
            </form.SubmitButton>
          )}
        </form.Subscribe>
      )}
    </form.Subscribe>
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
          data-token-type={tokenType}
          className={cn(
            'mx-auto grid w-full max-w-7xl gap-5 rounded-lg border bg-linear-to-br p-4 sm:p-5 lg:p-6',
            tokenTypePanelClasses
          )}>
          <div className='flex flex-col gap-1'>
            <h1 className='text-xl font-semibold tracking-tight'>
              {t`Basic Info`}
            </h1>
            <p className='text-sm text-muted-foreground'>
              {t`
                Shape template identity, movement, and sheet defaults.
              `}
            </p>
          </div>

          <div className='grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]'>
            <div className='grid content-start gap-4'>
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

            <div className='grid content-start gap-4'>
              <form.AppField name='name'>
                {({ TextField }) => (
                  <TextField label={t`Name`} placeholder={t`New Template`} />
                )}
              </form.AppField>
              <form.AppField name='description'>
                {({ TextareaField }) => (
                  <TextareaField
                    label={t`Description`}
                    optional
                    placeholder={t`Template description...`}
                  />
                )}
              </form.AppField>
              <div className='grid gap-4 md:grid-cols-[minmax(0,1fr)_10rem] md:items-start'>
                <div className='grid gap-2'>
                  <Label className='gap-1 text-sm leading-none font-medium'>
                    {t`Type`}
                  </Label>
                  <form.AppField name='metadata.type'>
                    {(typeField) => (
                      <TypeSelect
                        onChange={(nextType) =>
                          typeField.handleChange(nextType)
                        }
                        type={typeField.state.value}
                      />
                    )}
                  </form.AppField>
                </div>
                <form.AppField name='metadata.stepCount'>
                  {({ NumberField }) => (
                    <NumberField
                      label={t`Speed`}
                      placeholder={t`X feet`}
                      optional
                    />
                  )}
                </form.AppField>
              </div>
              <PublicField form={form} tokenType={tokenType} />
            </div>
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
        const cellSize = 192 / (size + 2);
        return (
          <div className='space-y-3'>
            <Label>{t`Token size (cells)`}</Label>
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
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void onUpload(file);
        }}
        ref={fileInputRef}
        type='file'
      />
      <Button
        data-token-type={tokenType}
        className={cn(
          'group flex min-h-20 flex-col items-center justify-center gap-2 rounded-md border border-dashed bg-muted/50 text-muted-foreground transition hover:bg-accent',
          tokenTypeHoverBorderClasses
        )}
        onClick={() => fileInputRef.current?.click()}
        type='button'>
        {assetPreview ? (
          <img
            alt=''
            className='h-20 w-full rounded-md object-cover'
            src={assetPreview}
          />
        ) : (
          <>
            <Upload className='size-5 transition group-hover:-translate-y-0.5' />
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
              <DropdownMenuTrigger className='lg:hidden' asChild>
                <Button type='button' variant='outline'>
                  <Images />
                  {t`Or select an icon preset`}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className='grid grid-cols-4 gap-3'>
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
            <div className='hidden grid-cols-4 gap-2 rounded-md border bg-card/60 p-2 lg:grid'>
              {iconPresets.map((preset) => (
                <button
                  aria-label={t`Select icon preset`}
                  data-token-type={tokenType}
                  className={cn(
                    'flex aspect-square items-center justify-center rounded-md border border-transparent bg-muted text-xl transition hover:border-border hover:bg-accent',
                    preset.id === iconPresetField.state.value &&
                      tokenTypeSelectedClasses
                  )}
                  key={preset.id}
                  onClick={() => {
                    iconPresetField.handleChange(preset.id);
                    clearAssetPreview();
                  }}
                  type='button'>
                  {preset.value}
                </button>
              ))}
            </div>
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
        <div className='rounded-md border bg-card/70 p-3'>
          <div className='flex items-start gap-3'>
            <div
              data-token-type={tokenType}
              className={cn(
                'flex size-8 shrink-0 items-center justify-center rounded-md border',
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
