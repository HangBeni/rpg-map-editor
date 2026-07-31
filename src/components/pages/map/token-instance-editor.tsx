import { Trans, useLingui } from '@lingui/react/macro';
import { revalidateLogic } from '@tanstack/form-core';
import { useSelector } from '@tanstack/react-form';
import { useHotkey } from '@tanstack/react-hotkeys';
import { useBlocker } from '@tanstack/react-router';
import { Eye, type LucideIcon, Save, Swords } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
import {
  MetadataSectionTabs,
  type TokenMetadataFormApi,
} from '@/components/pages/token-template/metadata-section-tabs';
import { TypeSelect } from '@/components/pages/token-template/type-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import {
  editorFormSchema,
  type PlacedToken,
  type TokenEdit,
} from '@/db/schemas/token-instance/validation';
import { normalizeTokenTemplateMetadata } from '@/db/schemas/token-template/metadata/validation';
import {
  parseTokenTemplateMetadata,
  type TokenTemplateType,
} from '@/db/schemas/token-template/validation';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/utils';
import { useAppForm } from '@/utils/form';
import { getPlacedTokenName } from '@/utils/token-instance';
import {
  tokenTypeBadgeClasses,
  tokenTypeEditorAccentClasses,
  tokenTypeEditorRailClasses,
  tokenTypePanelClasses,
} from '@/utils/token-sheet-styles';
import { iconPresets, type SheetSection } from '@/utils/token-template';

interface TokenInstanceEditorProps {
  onClose: () => void;
  onSave: (input: TokenEdit) => Promise<void>;
  token: PlacedToken;
}

export function TokenInstanceEditor({
  onClose,
  onSave,
  token,
}: TokenInstanceEditorProps) {
  const { t, i18n } = useLingui();
  const isMobile = useIsMobile();
  const [closeRequested, setCloseRequested] = useState(false);
  const [activeSection, setActiveSection] = useState<SheetSection>('inventory');
  const [metadataMode, setMetadataMode] = useState<'structured' | 'raw'>(
    'structured'
  );
  const tokenName = getPlacedTokenName(token);
  const tokenMetadata = useMemo(
    () => normalizeTokenTemplateMetadata(token.metadata),
    [token.metadata]
  );
  const defaultValues = useMemo(() => {
    return {
      id: token.id,
      name: tokenName,
      description: token.template.description,
      public: false,
      metadata: tokenMetadata,
      templateId: token.templateId,
      nameOverride: token.nameOverride ?? '',
      visibility: token.visibility,
      metadataJson: JSON.stringify(tokenMetadata, null, 2),
    };
  }, [token, tokenMetadata, tokenName]);

  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: 'submit',
      modeAfterSubmission: 'change',
    }),
    validators: {
      onDynamic: editorFormSchema,
    },
    onSubmit: async ({ value }) => {
      const metadata =
        metadataMode === 'raw'
          ? parseTokenTemplateMetadata(value.metadataJson)
          : value.metadata;
      await onSave({
        id: token.id,
        templateId: token.templateId,
        nameOverride: value.nameOverride.trim() || null,
        posX: token.posX,
        posY: token.posY,
        rotation: token.rotation,
        visibility: value.visibility,
        metadata,
      });
      form.reset({
        ...value,
        metadata,
        metadataJson: JSON.stringify(metadata, null, 2),
      });
      toast.success(t`Placed token saved`);
      onClose();
    },
  });
  const tokenType = useSelector(
    form.store,
    (state) => state.values.metadata.type as TokenTemplateType
  );
  useHotkey(
    'Mod+S',
    () => {
      if (form.state.isDefaultValue || form.state.isSubmitting) return;
      form.handleSubmit();
      onClose();
    },
    {
      requireReset: true,
    }
  );
  const isDirty = useSelector(form.store, (state) => state.isDirty);
  const {
    proceed,
    reset,
    status: blockerStatus,
  } = useBlocker({
    shouldBlockFn: () => form.state.isDirty,
    enableBeforeUnload: isDirty,
    withResolver: true,
  });
  const visibilityOptions = [
    { label: t`Public`, value: 'public' },
    { label: t`Hidden`, value: 'hidden' },
    { label: t`GM only`, value: 'gm_only' },
  ];
  const iconAssetUrl = token.template.iconAsset?.url;
  const presetIcon = iconPresets.find(
    (preset) => preset.id === tokenMetadata.iconPreset
  );

  const switchMetadataMode = (mode: 'structured' | 'raw') => {
    if (mode === metadataMode) return;

    if (mode === 'raw') {
      form.setFieldValue(
        'metadataJson',
        JSON.stringify(form.state.values.metadata, null, 2)
      );
      setMetadataMode('raw');
      return;
    }

    try {
      const metadata = parseTokenTemplateMetadata(
        form.state.values.metadataJson
      );
      form.setFieldValue('metadata', metadata);
      form.setFieldValue('metadataJson', JSON.stringify(metadata, null, 2));
      setMetadataMode('structured');
    } catch {
      void form.validateField('metadataJson', 'submit');
      toast.error(t`Fix the raw metadata before opening structured fields`);
    }
  };

  const requestClose = () => {
    if (form.state.isDirty) {
      setCloseRequested(true);
      return;
    }

    onClose();
  };
  const handleOpenChange = (open: boolean) => {
    if (!open) requestClose();
  };
  const cancelDiscard = () => {
    if (blockerStatus === 'blocked') reset?.();
    setCloseRequested(false);
  };
  const confirmDiscard = () => {
    if (blockerStatus === 'blocked') {
      proceed?.();
      return;
    }

    form.reset();
    setCloseRequested(false);
    onClose();
  };

  const editor = (
    <form
      className='flex min-h-0 flex-1 flex-col'
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        form.handleSubmit();
      }}>
      <form.AppForm>
        <header className='relative flex shrink-0 items-center gap-3 border-border border-b bg-background/95 px-4 py-3 pr-12 sm:px-5 sm:py-4'>
          <span
            className={cn(
              'absolute inset-y-0 left-0 w-1',
              tokenTypeEditorRailClasses
            )}
            data-token-type={tokenType}
          />
          <div
            className={cn(
              'flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-card',
              tokenTypeEditorAccentClasses
            )}
            data-token-type={tokenType}>
            {iconAssetUrl ? (
              <img
                alt=''
                className='size-full object-cover'
                src={iconAssetUrl}
              />
            ) : (
              (presetIcon?.value ?? <Swords className='size-5' />)
            )}
          </div>
          <div className='min-w-0 flex-1'>
            <div className='flex min-w-0 items-center gap-2'>
              <h2 className='truncate font-semibold text-lg tracking-tight'>
                {tokenName}
              </h2>
              <Badge
                className={cn('text-[10px] uppercase', tokenTypeBadgeClasses)}
                data-token-type={tokenType}
                variant='outline'>
                {tokenType}
              </Badge>
            </div>
            <p className='mt-1 font-mono text-[11px] text-muted-foreground'>
              <Trans>Edit placed token</Trans> · ({token.posX}, {token.posY})
            </p>
          </div>
        </header>

        <div className='min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-4'>
          <section
            className={cn(
              'grid gap-4 rounded-lg border bg-linear-to-br p-4',
              tokenTypePanelClasses
            )}
            data-token-type={tokenType}>
            <SectionHeading
              description={t`Set a map-specific name and choose who can see this token.`}
              icon={Eye}
              title={t`Identity`}
            />
            <div className='grid gap-3 sm:grid-cols-2'>
              <form.AppField name='nameOverride'>
                {({ TextField }) => (
                  <TextField
                    label={t`Name override`}
                    optional
                    placeholder={token.template.name}
                  />
                )}
              </form.AppField>
              <form.AppField name='visibility'>
                {({ SelectField }) => (
                  <SelectField
                    fullWidth
                    items={visibilityOptions}
                    label={t`Visibility`}
                    placeholder={t`Select visibility`}
                  />
                )}
              </form.AppField>
            </div>
            <div className='grid gap-3 sm:grid-cols-2'>
              <div className='grid gap-2'>
                <Label className='gap-1 font-medium text-sm leading-none'>
                  <Trans>Token type</Trans>
                  <span className='text-destructive'>*</span>
                </Label>
                <form.AppField name='metadata.type'>
                  {(typeField) => (
                    <TypeSelect
                      onChange={(nextType) => typeField.handleChange(nextType)}
                      type={typeField.state.value as TokenTemplateType}
                    />
                  )}
                </form.AppField>
              </div>
              <form.AppField name='metadata.stepCount'>
                {({ NumberField }) => (
                  <NumberField label={t`Step count`} optional />
                )}
              </form.AppField>
            </div>
          </section>

          <section className='grid gap-3'>
            <div className='flex items-center justify-end gap-2 px-1'>
              <Switch
                checked={metadataMode === 'raw'}
                id='json-mode'
                onCheckedChange={(checked) =>
                  switchMetadataMode(checked ? 'raw' : 'structured')
                }
              />
              <label
                className='font-medium text-muted-foreground text-sm'
                htmlFor='json-mode'>
                <Trans>Raw JSON</Trans>
              </label>
            </div>
            {metadataMode === 'structured' ? (
              <MetadataSectionTabs
                activeSection={activeSection}
                form={form as unknown as TokenMetadataFormApi}
                layout={isMobile ? 'sheet' : 'dialog'}
                setActiveSection={setActiveSection}
              />
            ) : (
              <form.AppField name='metadataJson'>
                {({ TextareaField }) => (
                  <TextareaField
                    className='min-h-80 resize-y bg-muted/30 font-mono text-xs leading-5'
                    label={t`Metadata`}
                    spellCheck={false}
                  />
                )}
              </form.AppField>
            )}
          </section>

          <details className='rounded-lg border bg-card/40 text-xs'>
            <summary className='cursor-pointer px-4 py-3 font-medium text-foreground'>
              <Trans>Record details</Trans>
            </summary>
            <dl className='grid gap-2 border-t px-4 py-3 font-mono text-[11px] text-muted-foreground'>
              <RecordDetail label={t`Token ID`} value={token.id} />
              <RecordDetail label={t`Map ID`} value={token.mapId} />
              <RecordDetail label={t`Owner ID`} value={token.ownerId ?? '—'} />
              <RecordDetail
                label={t`Modified by`}
                value={token.modifiedBy ?? '—'}
              />
              <RecordDetail label={t`Version`} value={String(token.version)} />
              <RecordDetail
                label={t`Created`}
                value={token.createdAt.toLocaleString(i18n.locale)}
              />
              <RecordDetail
                label={t`Updated`}
                value={token.updatedAt.toLocaleString(i18n.locale)}
              />
            </dl>
          </details>
        </div>

        <footer className='flex shrink-0 items-center justify-end gap-2 border-border border-t bg-background/95 px-4 py-3 backdrop-blur'>
          <Button onClick={requestClose} type='button' variant='outline'>
            <Trans>Cancel</Trans>
          </Button>
          <form.Subscribe
            selector={(state) => [state.isDirty, state.isSubmitting] as const}>
            {([dirty, submitting]) => (
              <form.SubmitButton disabled={!dirty || submitting}>
                <Save className='size-4' />
                <Trans>Save changes</Trans>
              </form.SubmitButton>
            )}
          </form.Subscribe>
        </footer>
      </form.AppForm>
    </form>
  );

  return (
    <>
      {isMobile ? (
        <Sheet open onOpenChange={handleOpenChange}>
          <SheetContent
            className='w-[min(36rem,calc(100vw-0.5rem))] max-w-none gap-0 border-border bg-background p-0 text-foreground sm:max-w-none'
            side='right'>
            <SheetHeader className='sr-only'>
              <SheetTitle>{t`Edit ${tokenName}`}</SheetTitle>
              <SheetDescription>
                {t`Edit this placed token instance.`}
              </SheetDescription>
            </SheetHeader>
            {editor}
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open onOpenChange={handleOpenChange}>
          <DialogContent className='flex max-h-[min(90svh,56rem)] flex-col gap-0 overflow-hidden border-border bg-background p-0 text-foreground sm:max-w-3xl'>
            <DialogHeader className='sr-only'>
              <DialogTitle>{t`Edit ${tokenName}`}</DialogTitle>
              <DialogDescription>
                {t`Edit this placed token instance.`}
              </DialogDescription>
            </DialogHeader>
            {editor}
          </DialogContent>
        </Dialog>
      )}

      <BlockerDialog
        onCancel={cancelDiscard}
        onProceed={confirmDiscard}
        open={closeRequested || blockerStatus === 'blocked'}
      />
    </>
  );
}

function SectionHeading({
  description,
  icon: Icon,
  title,
}: {
  description: string;
  icon: LucideIcon;
  title: string;
}) {
  return (
    <div className='flex items-start gap-3'>
      <span className='flex size-8 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground'>
        <Icon className='size-4' />
      </span>
      <div>
        <h3 className='font-semibold text-foreground text-sm'>{title}</h3>
        <p className='mt-1 text-muted-foreground text-xs leading-5'>
          {description}
        </p>
      </div>
    </div>
  );
}

function RecordDetail({ label, value }: { label: string; value: string }) {
  return (
    <div className='grid min-w-0 grid-cols-[6.5rem_minmax(0,1fr)] gap-3'>
      <dt>{label}</dt>
      <dd className='truncate text-foreground' title={value}>
        {value}
      </dd>
    </div>
  );
}
