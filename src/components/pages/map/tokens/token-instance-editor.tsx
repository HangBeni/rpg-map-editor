import { useLingui } from '@lingui/react/macro';
import { revalidateLogic } from '@tanstack/form-core';
import { useSelector } from '@tanstack/react-form';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  useBlocker,
  useNavigate,
  useRouteContext,
} from '@tanstack/react-router';
import { Save, Swords } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { templateCollectionKey } from '@/collections/query-keys';
import BlockerDialog from '@/components/blocker-dialog';
import { SharePopover } from '@/components/pages/map/shared/share-popover';
import {
  MetadataSectionTabs,
  type TokenMetadataFormApi,
  type TokenSheetView,
} from '@/components/pages/token-template/metadata-section-tabs';
import {
  IconPresetField,
  TokenSizeField,
} from '@/components/pages/token-template/token-sheet';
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
import {
  editorFormSchema,
  type PlacedToken,
  type TokenEdit,
  type TokenInstanceEditorForm,
} from '@/db/schemas/token-instance/validation';
import {
  getMovementLabel,
  getTokenTemplateLabel,
  normalizeTokenTemplateMetadata,
} from '@/db/schemas/token-template/metadata/validation';
import { type TokenTemplateType } from '@/db/schemas/token-template/validation';
import { useIsMobile } from '@/hooks/use-mobile';
import { useObjectUrl } from '@/hooks/use-object-url';
import { uploadAsset } from '@/server/upload-asset';
import { cn } from '@/utils';
import { useAppForm } from '@/utils/form';
import { compressImage, trimTransparentImage } from '@/utils/image-upload';
import { isMapBoundsError } from '@/utils/map-bounds';
import { getUserDisplayLabel } from '@/utils/name';
import { getPlacedTokenName } from '@/utils/token-instance';
import {
  tokenTypeAccentClasses,
  tokenTypeBadgeClasses,
} from '@/utils/token-sheet-styles';
import { iconPresets } from '@/utils/token-template';

interface TokenInstanceEditorProps {
  canManageVisibility: boolean;
  sessionId?: string;
  onClose: () => void;
  onSave: (input: TokenEdit) => Promise<void>;
  token: PlacedToken;
}
export function TokenInstanceEditor({
  canManageVisibility,
  sessionId,
  onClose,
  onSave,
  token,
}: TokenInstanceEditorProps) {
  const { t, i18n } = useLingui();
  const isMobile = useIsMobile();
  const [closeRequested, setCloseRequested] = useState(false);
  const [uploadedIcon, setUploadedIcon] = useState<{
    id: string;
    file: File;
  } | null>(null);
  const uploadedIconUrl = useObjectUrl(uploadedIcon?.file);
  const [uploading, setUploading] = useState(false);
  const [activeSection, setActiveSection] =
    useState<TokenSheetView>('overview');
  const { trpc, queryClient, auth } = useRouteContext({ from: '/_protected' });
  const { data: sourceTemplate } = useQuery(
    trpc.tokenTemplate.getById.queryOptions({ id: token.templateId })
  );
  const { mutateAsync: saveTemplate, isPending: savingTemplate } = useMutation(
    trpc.tokenTemplate.upsert.mutationOptions()
  );
  const navigate = useNavigate();
  const canManageOwnership = canManageVisibility && !!sessionId;
  const { data: session, isError: membersError } = useQuery(
    trpc.gameSession.get.queryOptions(
      { sessionId: sessionId ?? '' },
      {
        enabled: canManageOwnership,
      }
    )
  );
  const tokenName = getPlacedTokenName(token);
  const userIds = useMemo(
    () => [
      ...new Set(
        [token.ownerId, token.modifiedBy].filter((id): id is string => !!id)
      ),
    ],
    [token.ownerId, token.modifiedBy]
  );
  const { data: users } = useQuery(
    trpc.user.getByIds.queryOptions({ ids: userIds })
  );
  const userNameById = useMemo(() => {
    const map = new Map(
      (users ?? []).map((u) => [u.id, getUserDisplayLabel(u)])
    );
    return (id: string | null) => (id ? (map.get(id) ?? id) : null);
  }, [users]);
  const ownerOptions = (session?.members ?? [])
    .filter((member) => member.role !== 'viewer')
    .map((member) => ({
      value: member.id,
      label:
        member.role === 'player'
          ? getUserDisplayLabel(member)
          : `${getUserDisplayLabel(member)} (${t`GM`})`,
    }));
  if (
    token.ownerId &&
    !ownerOptions.some(({ value }) => value === token.ownerId)
  ) {
    ownerOptions.push({
      value: token.ownerId,
      label: userNameById(token.ownerId) ?? token.ownerId,
    });
  }
  const tokenMetadata = useMemo(
    () => normalizeTokenTemplateMetadata(token.metadata),
    [token.metadata]
  );
  const movementLabel = getMovementLabel(tokenMetadata.movementUnit);
  const copyToTemplate = async (update: boolean) => {
    if (
      update &&
      (!sourceTemplate || sourceTemplate.createdBy !== auth?.user.id)
    )
      return;
    try {
      await saveTemplate({
        ...(update ? { id: token.templateId } : {}),
        expectedVersion: update ? sourceTemplate?.version : undefined,
        name: tokenName,
        description:
          tokenMetadata.description === undefined
            ? token.template.description
            : tokenMetadata.description,
        iconAssetId: token.template.iconAsset?.id ?? null,
        public: update ? !!sourceTemplate?.public : false,
        metadata: tokenMetadata,
      });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: trpc.tokenTemplate.list.pathKey(),
        }),
        queryClient.invalidateQueries({
          queryKey: trpc.tokenTemplate.getById.queryKey(),
        }),
        queryClient.invalidateQueries({
          queryKey: templateCollectionKey(),
        }),
      ]);
      toast.success(
        update ? t`Token template saved` : t`Token template created`
      );
    } catch (error) {
      toast.error(t`Could not save token template`, {
        description: Error.isError(error) ? error.message : undefined,
      });
    }
  };
  const defaultValues = useMemo<TokenInstanceEditorForm>(() => {
    return {
      id: token.id,
      name: tokenName,
      description:
        tokenMetadata.description === undefined
          ? token.template.description
          : tokenMetadata.description,
      public: false,
      iconAssetId: tokenMetadata.iconAssetId,
      metadata: tokenMetadata,
      templateId: token.templateId,
      nameOverride: token.nameOverride ?? '',
      visibility: token.visibility,
      ownerId: token.ownerId,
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
      if (uploading) return;
      if (form.state.isDefaultValue) {
        setCloseRequested(false);
        onClose();
        return;
      }

      try {
        await onSave({
          id: token.id,
          templateId: token.templateId,
          nameOverride: value.nameOverride.trim() || null,
          posX: token.posX,
          posY: token.posY,
          rotation: token.rotation,
          visibility: value.visibility,
          ...(canManageOwnership && value.ownerId !== token.ownerId
            ? { ownerId: value.ownerId }
            : {}),
          metadata: {
            ...value.metadata,
            description: value.description,
            ...(value.iconAssetId !== undefined
              ? { iconAssetId: value.iconAssetId }
              : {}),
          },
        });
        form.reset({
          ...value,
          metadata: normalizeTokenTemplateMetadata(value.metadata),
          metadataJson: JSON.stringify(value.metadata, null, 2),
        });
        toast.success(t`Placed token saved`);
        onClose();
      } catch (error) {
        if (isMapBoundsError(error)) return;
        toast.error(t`Could not save token`, {
          description: Error.isError(error) ? error.message : undefined,
        });
      }
    },
  });
  const tokenType = useSelector(
    form.store,
    (state) => state.values.metadata.type as TokenTemplateType
  );
  const isDirty = useSelector(form.store, (state) => state.isDirty);
  const handleIconUpload = async (file: File) => {
    if (uploading || form.state.isSubmitting) return;
    setUploading(true);
    try {
      const data = new FormData();
      data.set('file', await compressImage(await trimTransparentImage(file)));
      data.set('folder', 'tokens');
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
    {
      label: t`Public`,
      value: 'public',
    },
    {
      label: t`Secret`,
      value: 'hidden',
    },
  ];
  const draftIconAssetId = useSelector(
    form.store,
    (state) => state.values.iconAssetId
  );
  const draftIconPreset = useSelector(
    form.store,
    (state) => state.values.metadata.iconPreset
  );
  const savedIconAssetUrl = token.template.iconAsset?.url;
  const iconAssetUrl =
    uploadedIcon && draftIconAssetId === uploadedIcon.id
      ? uploadedIconUrl
      : draftIconAssetId === tokenMetadata.iconAssetId
        ? savedIconAssetUrl
        : null;
  const presetIcon = iconPresets.find(
    (preset) => preset.id === draftIconPreset
  );
  const requestClose = () => {
    if (form.state.isSubmitting || uploading) return;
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
  const typeLabel = getTokenTemplateLabel(tokenType);
  const editor = (
    <form.Form
      form={form}
      submitDisabled={uploading}
      className={cn(
        '@container flex min-h-0 min-w-0 flex-1 flex-col font-folio-body text-folio-ink [--folio-accent:var(--foreground)]',
        tokenTypeAccentClasses
      )}
      data-token-type={tokenType}
      noValidate>
      <header className='flex flex-wrap items-center gap-4 border-b-[3px] border-double border-folio-rule bg-card p-4 pr-12'>
        <div
          className='flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-[3px] border-double border-folio-rule bg-folio-soft text-2xl'
          aria-hidden='true'>
          {iconAssetUrl ? (
            <img
              alt=''
              src={iconAssetUrl}
              className='h-full w-full object-cover'
            />
          ) : (
            (presetIcon?.value ?? <Swords className='size-6' />)
          )}
        </div>
        <div className='min-w-0 flex-1'>
          <h2 className='font-folio-display text-[clamp(1.5rem,3vw,2rem)] leading-[1.2] font-semibold'>
            {tokenName}
          </h2>
          <div className='mt-2 flex flex-wrap items-center gap-2'>
            <Badge
              className={cn(tokenTypeBadgeClasses)}
              data-token-type={tokenType}
              variant='outline'>
              {typeLabel}
            </Badge>
            <span className='text-xs text-muted-foreground'>{t`Edit placed token`}</span>
          </div>
        </div>
      </header>
      <div className='min-h-0 flex-1 overflow-y-auto p-4'>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <fieldset
              disabled={submitting || uploading}
              className='grid min-w-0 gap-4'>
              <section
                className='group/panel @container min-w-0 rounded-folio-panel border border-folio-rule bg-folio-paper p-6 text-folio-ink shadow-[inset_0_0_0_3px_var(--color-folio-paper),inset_0_0_0_4px_var(--border)]'
                aria-label={t`Identity`}>
                <div className='grid min-w-0 gap-6 @lg:grid-cols-[12rem_minmax(0,1fr)]'>
                  <form.Subscribe
                    selector={(state) => state.values.iconAssetId}>
                    {(iconAssetId) => {
                      const assetPreview =
                        uploadedIcon && iconAssetId === uploadedIcon.id
                          ? (uploadedIconUrl ?? null)
                          : iconAssetId === tokenMetadata.iconAssetId
                            ? (savedIconAssetUrl ?? null)
                            : null;
                      const appearanceForm =
                        form as unknown as TokenMetadataFormApi;
                      return (
                        <>
                          <div className='grid w-full max-w-52 min-w-0 content-start gap-3 justify-self-center'>
                            <IconPresetField
                              form={appearanceForm}
                              assetPreview={assetPreview}
                              onCrop={
                                iconAssetId
                                  ? () =>
                                      navigate({
                                        to: '/asset/$id',
                                        params: { id: iconAssetId },
                                        search: {
                                          map: token.mapId,
                                          token: token.id,
                                        },
                                      })
                                  : undefined
                              }
                              onUpload={handleIconUpload}
                              uploading={uploading}
                              tokenType={tokenType}
                            />
                          </div>
                          <TokenSizeField
                            form={appearanceForm}
                            assetPreview={assetPreview}
                            className='order-1 @lg:order-2 @lg:col-span-2 @lg:max-w-xl'
                          />
                        </>
                      );
                    }}
                  </form.Subscribe>
                  <div className='order-2 min-w-0 @lg:order-1'>
                    <div className='grid gap-4 sm:grid-cols-2'>
                      <form.AppField name='nameOverride'>
                        {({ TextField }) => (
                          <TextField
                            aria-label={t`Name override`}
                            label={t`Name override`}
                            required={false}
                            placeholder={token.template.name}
                          />
                        )}
                      </form.AppField>
                      <form.AppField name='visibility'>
                        {({ SelectField }) => (
                          <SelectField
                            fullWidth
                            disabled={!canManageVisibility}
                            items={visibilityOptions}
                            label={t`Visibility ( on the map )`}
                            placeholder={t`Select visibility`}
                          />
                        )}
                      </form.AppField>
                    </div>
                    {canManageOwnership && (
                      <div className='mt-4 grid gap-2'>
                        <div className='flex items-center gap-2 text-sm'>
                          <span>{t`Session members`}</span>
                          <SharePopover
                            mapId={token.mapId}
                            sessionId={sessionId}
                          />
                        </div>
                        <form.AppField name='ownerId'>
                          {(field) => (
                            <>
                              <field.SelectField
                                fullWidth
                                disabled={!session}
                                label={t`Token owner`}
                                placeholder={t`GM only`}
                                items={ownerOptions}
                              />
                              <Button
                                type='button'
                                variant='outline'
                                className='justify-self-start'
                                disabled={!field.state.value}
                                onClick={() => field.handleChange(null)}>
                                {t`Take back control`}
                              </Button>
                            </>
                          )}
                        </form.AppField>
                        <p className='text-xs text-muted-foreground'>
                          {membersError
                            ? t`Could not load session members`
                            : t`Missing someone? Invite them as a Player or change Viewer to Player in Session members.`}
                        </p>
                      </div>
                    )}
                    <div className='mt-4 grid gap-4 sm:grid-cols-2'>
                      <div className='grid content-start gap-2'>
                        <Label>{t`Type`}</Label>
                        <form.AppField name='metadata.type'>
                          {(field) => (
                            <TypeSelect
                              type={field.state.value as TokenTemplateType}
                              onChange={field.handleChange}
                            />
                          )}
                        </form.AppField>
                      </div>
                      <form.AppField name='metadata.stepCount'>
                        {({ NumberField }) => (
                          <NumberField
                            aria-label={movementLabel}
                            label={movementLabel}
                            optional
                          />
                        )}
                      </form.AppField>
                    </div>
                    <div className='mt-4'>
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
                    </div>
                  </div>
                </div>
                <p className='mt-4 border-t pt-3 text-xs text-muted-foreground'>{t`Changes apply to this map token. The template stays unchanged.`}</p>
              </section>
              <MetadataSectionTabs
                portraitContext={{ mapId: token.mapId, tokenId: token.id }}
                activeSection={activeSection}
                form={form as unknown as TokenMetadataFormApi}
                setActiveSection={setActiveSection}
              />
              <details className='text-xs text-muted-foreground'>
                <summary className='cursor-pointer py-3'>{t`Token details`}</summary>
                <dl className='grid gap-2 border-t py-3'>
                  <RecordDetail
                    label={t`Position`}
                    value={`${token.posX}, ${token.posY}`}
                  />
                  <RecordDetail
                    label={t`Facing`}
                    value={`${token.rotation}°`}
                  />
                  <RecordDetail label={t`Token ID`} value={token.id} />
                  <RecordDetail label={t`Map ID`} value={token.mapId} />
                  <RecordDetail
                    label={t`Owner`}
                    value={userNameById(token.ownerId) ?? '—'}
                  />
                  <RecordDetail
                    label={t`Modified by`}
                    value={userNameById(token.modifiedBy) ?? '—'}
                  />
                  <RecordDetail
                    label={t`Version`}
                    value={String(token.version)}
                  />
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
            </fieldset>
          )}
        </form.Subscribe>
      </div>
      <footer className='sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-foreground'>
        <div className='flex flex-wrap gap-2'>
          <Button
            type='button'
            variant='outline'
            disabled={savingTemplate || isDirty || uploading}
            onClick={async () => {
              await copyToTemplate(false);
            }}>{t`Create template from token`}</Button>
          {sourceTemplate?.createdBy === auth?.user.id && (
            <Button
              type='button'
              variant='outline'
              disabled={savingTemplate || isDirty || uploading}
              onClick={async () => {
                await copyToTemplate(true);
              }}>{t`Save token to template`}</Button>
          )}
        </div>
        <form.Subscribe
          selector={(state) =>
            [state.isDirty, state.isSubmitting, state.isValid] as const
          }>
          {([dirty, submitting, valid]) => (
            <>
              <p
                role='status'
                className='text-xs text-muted-foreground max-[39.999rem]:basis-full'>
                {uploading
                  ? t`Uploading…`
                  : submitting
                    ? t`Saving…`
                    : !valid && form.state.submissionAttempts > 0
                      ? t`Check the highlighted fields`
                      : dirty
                        ? t`Unsaved changes`
                        : t`All changes saved`}
              </p>
              <div className='flex gap-2 max-[39.999rem]:ml-auto'>
                <Button
                  onClick={requestClose}
                  disabled={submitting || uploading}
                  type='button'
                  variant='ghost'>{t`Cancel`}</Button>
                <form.SubmitButton disabled={!dirty || submitting || uploading}>
                  <Save className='size-4' />
                  {t`Save changes`}
                </form.SubmitButton>
              </div>
            </>
          )}
        </form.Subscribe>
      </footer>
    </form.Form>
  );
  return (
    <>
      {isMobile ? (
        <Sheet open onOpenChange={handleOpenChange}>
          <SheetContent
            className='@container w-full max-w-full min-w-0 gap-0 bg-muted p-0 font-folio-body text-folio-ink [--folio-accent:var(--foreground)] sm:max-w-none'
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
          <DialogContent className='@container flex h-[min(90svh,58rem)] max-h-[90svh] min-w-0 flex-col gap-0 overflow-hidden bg-muted p-0 font-folio-body text-folio-ink [--folio-accent:var(--foreground)] sm:max-w-6xl'>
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
