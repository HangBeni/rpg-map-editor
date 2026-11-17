import { useLingui } from '@lingui/react/macro';
import { revalidateLogic } from '@tanstack/form-core';
import { useSelector } from '@tanstack/react-form';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Link,
  useBlocker,
  useNavigate,
  useRouteContext,
} from '@tanstack/react-router';
import { TRPCClientError } from '@trpc/client';
import {
  ArrowLeft,
  CopyPlus,
  EyeOff,
  LibraryBig,
  Lock,
  RotateCcw,
  Save,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
import { CollectionSyncStatus } from '@/components/collection-sync-status';
import {
  MetadataSectionTabs,
  type TokenSheetView,
} from '@/components/pages/token-template/metadata-section-tabs';
import { BasicInfoSection } from '@/components/pages/token-template/token-sheet-basic-info';
import { Button } from '@/components/ui/button';
import { useSidebar } from '@/components/ui/sidebar';
import type { TokenTemplateWithAccess } from '@/db/schemas/token-template/validation';
import {
  getTokenTemplateFormValues,
  tokenTemplateFormSchema,
} from '@/db/schemas/token-template/validation';
import { useFormLocaleValidation } from '@/hooks/use-form-locale-validation';
import { useObjectUrl } from '@/hooks/use-object-url';
import { useTokenTemplatePresence } from '@/hooks/use-token-template-presence';
import type { TemplatePresencePeer } from '@/server/presence';
import { uploadAsset } from '@/server/upload-asset';
import { cn } from '@/utils';
import { useAppForm } from '@/utils/form';
import { compressImage, trimTransparentImage } from '@/utils/image-upload';
import { getUserDisplayLabel } from '@/utils/name';
import { tokenTypeAccentClasses } from '@/utils/token-sheet-styles';

import { TokenTemplateSharePopover } from './share-popover';
import {
  describeField,
  TokenPresenceIndicator,
} from './token-presence-indicator';

export {
  IconPresetField,
  TokenSizeField,
} from '@/components/pages/token-template/token-sheet-basic-info';

interface TokenSheetProps {
  tokenTemplate?: TokenTemplateWithAccess;
}
export default function TokenSheet({ tokenTemplate }: TokenSheetProps) {
  const { t, i18n } = useLingui();
  const { trpc, queryClient, auth } = useRouteContext({
    from: '/_protected/token/$id',
  });
  const userId = auth?.user.id;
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
      if ((value.id && (form.state.isDefaultValue || locked)) || uploading)
        return;
      try {
        const saved = await upsertTemplate({
          ...value,
          expectedVersion: value.id ? value.version : undefined,
        });
        form.reset({ ...value, id: saved.id, version: saved.version });
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: trpc.tokenTemplate.getById.queryKey({ id: saved.id }),
          }),
          queryClient.invalidateQueries({
            queryKey: trpc.tokenTemplate.list.pathKey(),
          }),
        ]);
        await navigate({
          to: '/token/$id',
          params: { id: saved.id },
          replace: true,
        });
        toast.success(t`Token template saved`);
      } catch (error) {
        if (error instanceof TRPCClientError && error.data?.code === 'CONFLICT')
          sync.requireReload();
        toast.error(t`Error during action`, {
          description: Error.isError(error) ? error.message : undefined,
        });
      }
    },
  });

  // TanStack Form ignores defaultValues changes; re-apply remote updates.
  useEffect(() => {
    if (form.state.isDefaultValue) form.reset(defaultValues);
  }, [defaultValues, form]);

  const isDirty = useSelector(form.store, (state) => !state.isDefaultValue);
  const templateId = useSelector(form.store, (state) => state.values.id);
  const templateVersion = useSelector(
    form.store,
    (state) => state.values.version
  );
  const iconAssetId = useSelector(
    form.store,
    (state) => state.values.iconAssetId
  );
  const { data: iconAssetUrl } = useQuery({
    ...trpc.asset.getUrl.queryOptions({ id: iconAssetId ?? '' }),
    enabled: !!iconAssetId && iconAssetId !== tokenTemplate?.iconAsset?.id,
  });
  const [activeField, setActiveField] = useState<string | null>(null);
  const sync = useTokenTemplatePresence({
    templateId,
    expectedVersion: templateVersion,
    editing: isDirty && tokenTemplate?.accessRole !== 'viewer',
    activeField: activeField ?? undefined,
  });
  const { peers } = sync;
  const otherPeers = useMemo(
    () => peers.filter((peer) => peer.userId !== userId),
    [peers, userId]
  );
  const editors = otherPeers.filter((peer) => peer.editing);
  const locked = editors.length > 0 || sync.conflicted || sync.acquiringLock;
  // A cloned sheet (no id yet) will be owned by the current user, so it is
  // editable even when the source template is read-only for them.
  const readOnly = tokenTemplate?.accessRole === 'viewer' && !!templateId;
  const showNames = !!tokenTemplate && tokenTemplate.createdBy === userId;
  const peerIds = useMemo(
    () => otherPeers.map((peer) => peer.userId),
    [otherPeers]
  );
  const { data: peerUsers } = useQuery(
    trpc.user.getByIds.queryOptions(
      { ids: peerIds },
      { enabled: showNames && peerIds.length > 0 }
    )
  );
  const peerLabel = (peer: TemplatePresencePeer) => {
    if (!showNames) return t`Someone`;
    const user = peerUsers?.find((candidate) => candidate.id === peer.userId);
    return user ? getUserDisplayLabel(user) : t`Someone`;
  };
  const lockMessage = (() => {
    if (sync.conflicted)
      return t`This sheet changed or another user is editing it. Reload it to discard your unsaved changes before editing again.`;
    if (sync.acquiringLock && !editors.length)
      return t`Securing editing access…`;
    if (!showNames)
      return t`Someone is editing this sheet. Changes are locked.`;
    const editor = editors[0];
    if (!editor) return t`Someone is editing this sheet. Changes are locked.`;
    const label = peerLabel(editor);
    const field = editor.fields[0];
    return field
      ? t`${label} is editing ${describeField(field)}. Changes are locked.`
      : t`${label} is editing. Changes are locked.`;
  })();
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

  useFormLocaleValidation(form, i18n.locale);
  return (
    <>
      <form.Form
        form={form}
        submitDisabled={uploading}
        onFocusCapture={(event) => {
          const target = event.target as HTMLElement | null;
          setActiveField(
            target
              ?.closest('input, textarea, select, [role=combobox]')
              ?.getAttribute('name') ?? null
          );
        }}
        className='pxl-folio @container flex min-h-[calc(100svh-3.5rem)] min-w-0 flex-col bg-muted font-folio-body text-folio-ink [--folio-accent:var(--foreground)]'
        noValidate>
        <CollectionSyncStatus state={sync} />
        <form.Subscribe
          selector={(state) =>
            [
              state.values.metadata.type,
              state.isSubmitting,
              state.values.id,
            ] as const
          }>
          {([tokenType, submitting]) => (
            <>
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
                  <Button
                    asChild
                    variant='ghost'
                    aria-label={t`Back to dashboard`}>
                    <Link to='/dashboard'>
                      <ArrowLeft />
                      <span className='hidden sm:inline'>{t`Back to dashboard`}</span>
                    </Link>
                  </Button>
                </div>
                <form.Subscribe
                  selector={(state) =>
                    [state.values.id, state.isDefaultValue] as const
                  }>
                  {([id]) => (
                    <div className='flex flex-wrap items-center gap-2'>
                      {otherPeers.length > 0 && (
                        <TokenPresenceIndicator
                          peers={otherPeers}
                          showNames={showNames}
                          showTooltip={!readOnly}
                        />
                      )}
                      {id && tokenTemplate?.accessRole === 'owner' && (
                        <TokenTemplateSharePopover templateId={id} />
                      )}
                      <Button
                        type='button'
                        variant='ghost'
                        aria-label={t`Clone sheet`}
                        disabled={!id}
                        onClick={async () => {
                          form.setFieldValue('id', undefined);
                          form.setFieldValue(
                            'name',
                            t`${form.state.values.name} Variant`
                          );
                          // A clone starts private and unshared; the owner
                          // decides later whether to share or publish it.
                          form.setFieldValue('public', false);
                          await form.handleSubmit();
                        }}>
                        <CopyPlus />
                        <span className='hidden sm:inline'>{t`Clone sheet`}</span>
                      </Button>
                    </div>
                  )}
                </form.Subscribe>
              </header>
              {locked && (
                <div
                  role='alert'
                  className='flex items-center gap-2 border-b border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm text-amber-700 dark:text-amber-400'>
                  <Lock className='size-4 shrink-0' aria-hidden='true' />
                  <span>{lockMessage}</span>
                  {sync.conflicted && (
                    <Button
                      type='button'
                      variant='outline'
                      onClick={() => window.location.reload()}>
                      {t`Reload sheet`}
                    </Button>
                  )}
                </div>
              )}
              {readOnly && (
                <div
                  role='status'
                  className='flex items-center gap-2 border-b border-border bg-muted/50 px-4 py-2 text-sm text-muted-foreground'>
                  <EyeOff className='size-4 shrink-0' aria-hidden='true' />
                  <span>
                    {t`You have read-only access to this sheet. Clone it to make your own copy.`}
                  </span>
                </div>
              )}
              <fieldset
                disabled={uploading || submitting || locked || readOnly}
                className={cn('contents', tokenTypeAccentClasses)}
                data-token-type={tokenType}>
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
                              : (iconAssetUrl?.url ?? null)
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
                          {readOnly
                            ? t`Read-only access`
                            : uploading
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
                        {!readOnly && (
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
                                (!!id && unchanged) ||
                                saving ||
                                uploading ||
                                locked
                              }>
                              <Save />
                              {t`Save sheet`}
                            </form.SubmitButton>
                          </div>
                        )}
                      </>
                    )}
                  </form.Subscribe>
                </footer>
              </fieldset>
            </>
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
