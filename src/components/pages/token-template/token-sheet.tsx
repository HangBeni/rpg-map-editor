import { Trans, useLingui } from '@lingui/react/macro';
import { revalidateLogic } from '@tanstack/form-core';
import { useHotkey } from '@tanstack/react-hotkeys';
import { useMutation } from '@tanstack/react-query';
import { useNavigate, useRouteContext } from '@tanstack/react-router';
import {
  CircleDashed,
  CopyPlus,
  Globe2,
  Images,
  RotateCcw,
  Save,
  Swords,
  Upload,
} from 'lucide-react';
import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { toast } from 'sonner';

import { AbilitiesSection } from '@/components/pages/token-template/abilities-section';
import { CustomGroupsSection } from '@/components/pages/token-template/custom-groups-section';
import { ExtrasSection } from '@/components/pages/token-template/extras-section';
import { InventorySection } from '@/components/pages/token-template/inventory-section';
import {
  tokenTypeBadgeClasses,
  tokenTypeEditorAccentClasses,
  tokenTypeEditorSurfaceClasses,
  tokenTypeHoverBorderClasses,
  tokenTypePanelClasses,
  tokenTypeSelectedClasses,
} from '@/components/pages/token-template/token-sheet-styles';
import type { FormErrorMap } from '@/components/pages/token-template/token-sheet-types';
import { hasSectionError } from '@/components/pages/token-template/token-sheet-types';
import { TypeSelect } from '@/components/pages/token-template/type-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { useSidebar } from '@/components/ui/sidebar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';
import {
  getTokenTemplateFormValues,
  tokenTemplateFormSchema,
} from '@/db/schemas/token-template/validation';
import { cn } from '@/utils';
import { useAppForm } from '@/utils/form';
import {
  iconPresets,
  type SheetSection,
  sectionOptions,
} from '@/utils/token-template';

interface TokenSheetProps {
  tokenTemplate?: TokenTemplateWithAsset;
}

type TokenTemplateFormApi = Parameters<typeof InventorySection>[0]['form'];

export default function TokenSheet({ tokenTemplate }: TokenSheetProps) {
  const { t, i18n } = useLingui();
  const { trpc, queryClient } = useRouteContext({
    from: '/_protected/token/$id',
  });
  const { toggleSidebar } = useSidebar();
  const navigate = useNavigate({ from: '/token/$id' });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeSection, setActiveSection] = useState<SheetSection>('inventory');
  const [assetPreview, setAssetPreview] = useState<string | null>(null);
  const defaultValues = useMemo(
    () => getTokenTemplateFormValues(tokenTemplate),
    [tokenTemplate]
  );

  const { mutateAsync: upsertTemplate } = useMutation(
    trpc.tokenTemplate.upsert.mutationOptions({
      onSuccess: async (saved) => {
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
      if (form.state.isDefaultValue) return;
      try {
        await upsertTemplate(value);
        form.reset(value);
      } catch (error) {
        if (Error.isError(error)) {
          toast.error(t`Error during action`, { description: error.message });
        }
      }
    },
  });

  useHotkey(
    'Mod+S',
    () => {
      if (form.state.isDefaultValue || form.state.isSubmitting) return;
      form.handleSubmit();
    },
    {
      requireReset: true,
    }
  );

  useEffect(() => {
    return () => {
      if (assetPreview) URL.revokeObjectURL(assetPreview);
    };
  }, [assetPreview]);

  /*
    biome-ignore lint/correctness/useExhaustiveDependencies: Revalidate the form
    after a locale change if it was already submitted,
    so the error messages update to the new language
   */
  useEffect(() => {
    if (form.state.submissionAttempts) {
      form.validate('submit');
    }
  }, [i18n.locale, form.validate, form.state.submissionAttempts]);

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
        <TokenSheetHeader form={form} toggleSidebar={toggleSidebar} />
        <main className='grid flex-1 gap-3 overflow-auto p-3 sm:p-4 lg:p-6'>
          <BasicInfoSection
            assetPreview={assetPreview}
            fileInputRef={fileInputRef}
            form={form}
            setAssetPreview={setAssetPreview}
          />
          <SectionTabs
            activeSection={activeSection}
            form={form}
            setActiveSection={setActiveSection}
          />
        </main>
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
                <span className='text-sm'>
                  <Trans>Unsaved</Trans>
                </span>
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
              <Trans>Create Variant</Trans>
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
  return (
    <form.Subscribe selector={(state) => state.isDefaultValue}>
      {(isDefaultValue) => (
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <form.SubmitButton
              className='w-full sm:w-auto'
              disabled={isDefaultValue || isSubmitting}>
              <Save className='size-4' />
              <Trans>Save</Trans>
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
  setAssetPreview,
}: {
  assetPreview: string | null;
  fileInputRef: RefObject<HTMLInputElement | null>;
  form: TokenTemplateFormApi;
  setAssetPreview: Dispatch<SetStateAction<string | null>>;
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
            <h1 className='font-semibold text-xl tracking-tight'>
              <Trans>Basic Info</Trans>
            </h1>
            <p className='text-muted-foreground text-sm'>
              <Trans>
                Shape template identity, movement, and sheet defaults.
              </Trans>
            </p>
          </div>

          <div className='grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]'>
            <IconPresetField
              assetPreview={assetPreview}
              fileInputRef={fileInputRef}
              form={form}
              setAssetPreview={setAssetPreview}
              tokenType={tokenType}
            />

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
                  <Label className='gap-1 font-medium text-sm leading-none'>
                    <Trans>Type</Trans>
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

function IconPresetField({
  assetPreview,
  fileInputRef,
  form,
  setAssetPreview,
  tokenType,
}: {
  assetPreview: string | null;
  fileInputRef: RefObject<HTMLInputElement | null>;
  form: TokenTemplateFormApi;
  setAssetPreview: Dispatch<SetStateAction<string | null>>;
  tokenType: TokenTemplateFormApi['state']['values']['metadata']['type'];
}) {
  const { t } = useLingui();
  const clearAssetPreview = () => {
    setAssetPreview((previous) => {
      if (previous) URL.revokeObjectURL(previous);
      return null;
    });
  };

  return (
    <div className='grid gap-3'>
      <Label className='text-muted-foreground text-xs'>
        <Trans>Icon</Trans>
      </Label>
      <input
        accept='image/*'
        className='hidden'
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          setAssetPreview((previous) => {
            if (previous) URL.revokeObjectURL(previous);
            return URL.createObjectURL(file);
          });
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
              <Trans>Upload placeholder</Trans>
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
                  <Trans>Or select an icon preset</Trans>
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
              <p className='text-muted-foreground text-xs leading-relaxed'>
                <Trans>Visible in public token template browsing.</Trans>
              </p>
            </div>
          </div>
        </div>
      )}
    </form.AppField>
  );
}

function SectionTabs({
  activeSection,
  form,
  setActiveSection,
}: {
  activeSection: SheetSection;
  form: TokenTemplateFormApi;
  setActiveSection: Dispatch<SetStateAction<SheetSection>>;
}) {
  return (
    <form.Subscribe selector={(state) => state.values.metadata.type}>
      {(tokenType) => (
        <section className='mx-auto w-full max-w-7xl'>
          <form.Subscribe
            selector={(state) => state.errors[0] as FormErrorMap | undefined}>
            {(errors) => (
              <Tabs
                className='gap-3 lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start'
                onValueChange={(value) =>
                  setActiveSection(value as SheetSection)
                }
                value={activeSection}>
                <TabsList
                  className={cn(
                    'grid h-auto! w-full grid-cols-2 gap-2 rounded-lg border bg-linear-to-br from-card via-card to-muted/40 p-2 shadow-sm lg:sticky lg:top-4 lg:flex lg:flex-col lg:items-stretch lg:p-3',
                    tokenTypeEditorSurfaceClasses
                  )}
                  data-token-type={tokenType}>
                  {sectionOptions.map((section) => {
                    const SectionIcon = section.icon;
                    const hasErrors = hasSectionError(errors, section.value);
                    return (
                      <TabsTrigger
                        aria-invalid={hasErrors || undefined}
                        data-token-type={tokenType}
                        className={cn(
                          'h-auto min-w-0 justify-start gap-2 rounded-md border border-transparent bg-background/55 px-2 py-2 text-left text-muted-foreground shadow-xs hover:bg-accent hover:text-accent-foreground data-[state=active]:border-border data-[state=active]:bg-background data-[state=active]:text-foreground sm:px-3 lg:h-14',
                          hasErrors &&
                            'border-destructive/80 text-destructive hover:border-destructive hover:text-destructive data-[state=active]:border-destructive data-[state=active]:text-destructive'
                        )}
                        key={section.value}
                        type='button'
                        value={section.value}>
                        <span
                          className={cn(
                            'flex size-8 shrink-0 items-center justify-center rounded-md border',
                            tokenTypeEditorAccentClasses,
                            hasErrors &&
                              'border-destructive/60 bg-destructive/10 text-destructive'
                          )}
                          data-token-type={tokenType}>
                          <SectionIcon className='size-4' />
                        </span>
                        <span className='min-w-0 flex-1'>
                          <span className='block truncate text-xs sm:text-sm'>
                            <SectionLabel section={section.value} />
                          </span>
                        </span>
                        <span className='inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md border bg-muted/70 px-1.5 font-semibold text-muted-foreground text-xs tabular-nums'>
                          <SectionCount form={form} section={section.value} />
                        </span>
                      </TabsTrigger>
                    );
                  })}
                </TabsList>

                <div
                  className={cn(
                    'rounded-lg border bg-linear-to-br from-card via-card to-muted/30 p-3 shadow-sm sm:p-4 lg:min-h-136 lg:p-5',
                    tokenTypeEditorSurfaceClasses
                  )}
                  data-token-type={tokenType}>
                  <TabsContent value='inventory'>
                    <InventorySection form={form} tokenType={tokenType} />
                  </TabsContent>
                  <TabsContent value='abilities'>
                    <AbilitiesSection form={form} tokenType={tokenType} />
                  </TabsContent>
                  <TabsContent value='customGroups'>
                    <CustomGroupsSection form={form} tokenType={tokenType} />
                  </TabsContent>
                  <TabsContent value='extras'>
                    <ExtrasSection form={form} tokenType={tokenType} />
                  </TabsContent>
                </div>
              </Tabs>
            )}
          </form.Subscribe>
        </section>
      )}
    </form.Subscribe>
  );
}

function SectionCount({
  form,
  section,
}: {
  form: TokenTemplateFormApi;
  section: SheetSection;
}) {
  switch (section) {
    case 'abilities':
      return (
        <form.AppField name='metadata.abilities' mode='array'>
          {(field) => field.state.value.length}
        </form.AppField>
      );
    case 'customGroups':
      return (
        <form.AppField name='metadata.customGroups' mode='array'>
          {(field) => field.state.value.length}
        </form.AppField>
      );
    case 'extras':
      return (
        <form.AppField name='metadata.extras.tags' mode='array'>
          {(field) => field.state.value.length}
        </form.AppField>
      );
    case 'inventory':
      return (
        <form.AppField name='metadata.inventory' mode='array'>
          {(field) => field.state.value.length}
        </form.AppField>
      );
  }
}

function SectionLabel({ section }: { section: SheetSection }) {
  switch (section) {
    case 'abilities':
      return <Trans>Abilities</Trans>;
    case 'customGroups':
      return <Trans>Custom Groups</Trans>;
    case 'extras':
      return <Trans>Extras</Trans>;
    case 'inventory':
      return <Trans>Inventory</Trans>;
  }
}
