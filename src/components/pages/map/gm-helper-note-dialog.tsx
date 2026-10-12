import { useLingui } from '@lingui/react/macro';
import { useSelector } from '@tanstack/react-form';
import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { Move, Pencil, Send, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NoteMarkdown } from '@/components/ui/note-markdown';
import { Separator } from '@/components/ui/separator';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  gmHelperNoteFormSchema,
  type GmHelperNote,
} from '@/db/schemas/gm-helper-note/validation';
import { useObjectUrl } from '@/hooks/use-object-url';
import { uploadAsset } from '@/server/upload-asset';
import { cn } from '@/utils';
import { useAppForm } from '@/utils/form';
import { getFieldErrorMessage } from '@/utils/form-errors';
import { compressImage } from '@/utils/image-upload';
import { getNoteReadingText } from '@/utils/note-markdown';

export function GmHelperNoteDialog({
  mapId,
  sessionId,
  canPresent,
  note,
  initialPosition,
  onClose,
  onSaved,
  onMove,
}: {
  mapId: string;
  sessionId?: string;
  canPresent: boolean;
  note: GmHelperNote | null;
  initialPosition: { x: number; y: number } | null;
  onClose: () => void;
  onSaved: (note: GmHelperNote) => void;
  onMove: (note: GmHelperNote) => void;
}) {
  const { t } = useLingui();
  const { trpc, trpcClient, queryClient } = useRouteContext({
    from: '/_protected',
  });
  const [editing, setEditing] = useState(!note);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [capturedSelection, setSelection] = useState<{
    start: number;
    end: number;
    text: string;
    noteId: string;
    revision: number;
  } | null>(null);
  const selection =
    capturedSelection?.noteId === note?.id &&
    capturedSelection?.revision === note?.revision
      ? capturedSelection
      : null;
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(true);
  const stagedAsset = useRef<{ file: File; id: string } | null>(null);
  const opener = useRef<HTMLElement | null>(
    typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
  );
  const audioRef = useRef<HTMLAudioElement>(null);
  const [textElement, setTextElement] = useState<HTMLDivElement | null>(null);
  const mediaQuery = useQuery({
    ...trpc.gmHelperNote.getMedia.queryOptions({ id: note?.id ?? '' }),
    enabled: !!note && note.kind !== 'text',
    retry: false,
  });
  const selectionValid =
    !!selection?.text.trim() && selection.text.length <= 4000;

  const discardUpload = useCallback(async () => {
    const id = stagedAsset.current?.id;
    stagedAsset.current = null;
    if (id) {
      // Cleanup is best-effort; the server rejects removal if a note already references it.
      await trpcClient.asset.remove.mutate({ id }).catch(() => undefined);
    }
  }, [trpcClient]);

  useEffect(() => {
    mounted.current = true;
    const audio = audioRef.current;
    return () => {
      mounted.current = false;
      audio?.pause();
      if (!busy.current) void discardUpload();
    };
  }, [discardUpload]);

  useEffect(() => {
    if (editing || note?.kind !== 'text') return;
    const content = textElement;
    if (!content) return;
    const readingText = getNoteReadingText(note.textBody ?? '');
    let selecting = false;
    const capture = () => {
      // Updating the preview changes the centered dialog's height. Wait until
      // the pointer is released so the text cannot move during selection.
      if (selecting) return;
      const selected = window.getSelection();
      if (!selected?.rangeCount) return;
      const range = selected.getRangeAt(0);
      if (!range.intersectsNode(content)) return;
      const bodyRange = document.createRange();
      bodyRange.selectNodeContents(content);
      const excerpt = range.cloneRange();
      // Native selections can use element boundaries or extend past the body.
      // Restrict the excerpt to the note and derive offsets from its text.
      if (excerpt.compareBoundaryPoints(Range.START_TO_START, bodyRange) < 0)
        excerpt.setStart(bodyRange.startContainer, bodyRange.startOffset);
      if (excerpt.compareBoundaryPoints(Range.END_TO_END, bodyRange) > 0)
        excerpt.setEnd(bodyRange.endContainer, bodyRange.endOffset);
      const prefix = bodyRange.cloneRange();
      prefix.setEnd(excerpt.startContainer, excerpt.startOffset);
      const start = prefix.toString().length;
      const text = excerpt.toString();
      setSelection(
        excerpt.collapsed ||
          content.textContent !== readingText ||
          readingText.slice(start, start + text.length) !== text
          ? null
          : {
              start,
              end: start + text.length,
              text,
              noteId: note.id,
              revision: note.revision,
            }
      );
    };
    const startSelection = () => {
      selecting = true;
    };
    const finishSelection = () => {
      if (!selecting) return;
      selecting = false;
      capture();
    };
    content.addEventListener('pointerdown', startSelection);
    document.addEventListener('pointerup', finishSelection, true);
    document.addEventListener('pointercancel', finishSelection, true);
    document.addEventListener('selectionchange', capture);
    return () => {
      content.removeEventListener('pointerdown', startSelection);
      document.removeEventListener('pointerup', finishSelection, true);
      document.removeEventListener('pointercancel', finishSelection, true);
      document.removeEventListener('selectionchange', capture);
    };
  }, [
    editing,
    note?.id,
    note?.kind,
    note?.revision,
    note?.textBody,
    textElement,
  ]);

  const runAction = async (
    action: () => Promise<void>,
    errorMessage: string
  ) => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    try {
      await action();
    } catch (error) {
      if (mounted.current)
        toast.error(errorMessage, {
          description: error instanceof Error ? error.message : undefined,
        });
    } finally {
      busy.current = false;
      if (mounted.current) setPending(false);
      else await discardUpload();
    }
  };

  const close = () => {
    if (busy.current) return;
    audioRef.current?.pause();
    void discardUpload();
    onClose();
  };

  const form = useAppForm({
    defaultValues: {
      name: note?.name ?? '',
      description: note?.description ?? '',
      kind: note?.kind ?? ('text' as GmHelperNote['kind']),
      textBody: note?.textBody ?? '',
      altText: note?.altText ?? '',
      assetId: note?.assetId ?? null,
      file: null as File | null,
    },
    validators: { onSubmit: gmHelperNoteFormSchema },
    onSubmit: async ({
      value: { name, description, kind, textBody, altText, file },
    }) => {
      await runAction(
        async () => {
          let assetId = note?.assetId ?? null;
          if (kind !== 'text' && file) {
            if (stagedAsset.current?.file === file)
              assetId = stagedAsset.current.id;
            else {
              const data = new FormData();
              data.set('file', await compressImage(file));
              data.set('folder', 'gmHelpers');
              data.set('mapId', mapId);
              const uploaded = await uploadAsset({ data });
              stagedAsset.current = { file, id: uploaded.id };
              assetId = uploaded.id;
            }
            if (!mounted.current) return;
          }
          if (kind !== 'text' && !assetId)
            throw new Error(t`Choose an image or audio file first.`);
          const content = {
            name: name.trim(),
            description: description?.trim() || null,
            textBody: kind === 'text' ? textBody : null,
            assetId: kind === 'text' ? null : assetId,
            altText: kind === 'image' ? altText?.trim() || null : null,
          };
          let saved: GmHelperNote;
          if (note)
            saved = await trpcClient.gmHelperNote.update.mutate({
              id: note.id,
              expectedRevision: note.revision,
              data: content,
            });
          else {
            if (!initialPosition)
              throw new Error(t`Choose a map cell for this note.`);
            saved = await trpcClient.gmHelperNote.create.mutate({
              mapId,
              kind,
              ...content,
              posX: initialPosition.x,
              posY: initialPosition.y,
            });
          }
          stagedAsset.current = null;
          form.reset({
            name: saved.name,
            description: saved.description ?? '',
            kind: saved.kind,
            textBody: saved.textBody ?? '',
            altText: saved.altText ?? '',
            assetId: saved.assetId,
            file: null,
          });
          setSelection(null);
          setEditing(false);
          onSaved(saved);
          await queryClient.invalidateQueries(
            trpc.gmHelperNote.listForMap.queryOptions({ mapId })
          );
          if (saved.kind !== 'text')
            await queryClient.invalidateQueries(
              trpc.gmHelperNote.getMedia.queryOptions({ id: saved.id })
            );
          toast.success(note ? t`GM note saved` : t`GM note placed`);
        },
        t`Could not save GM note`
      );
    },
  });
  const { kind, file, altText } = useSelector(
    form.store,
    (state) => state.values
  );
  const previewUrl = useObjectUrl(file ?? undefined);
  const mediaSource = previewUrl ?? mediaQuery.data?.url;

  const cancelEdit = () => {
    if (!note) {
      close();
      return;
    }
    void discardUpload();
    form.reset();
    setEditing(false);
  };

  const present = () => {
    if (!note || !sessionId || !canPresent) return;
    void runAction(
      async () => {
        const input = {
          sessionId,
          helperNoteId: note.id,
          expectedRevision: note.revision,
        };
        if (note.kind === 'text' && selectionValid && selection)
          await trpcClient.gmSessionCue.showText.mutate({
            ...input,
            selectionStart: selection.start,
            selectionEnd: selection.end,
            selectionBasis: 'reading-v1',
          });
        else if (note.kind === 'image')
          await trpcClient.gmSessionCue.showImage.mutate(input);
        else if (note.kind === 'audio') {
          await trpcClient.gmSessionCue.playAudio.mutate(input);
          onClose();
        }

        await queryClient.invalidateQueries(
          trpc.gmSessionCue.getState.queryOptions({ sessionId })
        );

        toast.success(
          note.kind === 'audio'
            ? t`Player audio queued`
            : t`Presentation updated for players`
        );
      },
      t`Could not present this note`
    );
  };

  const deleteNote = () => {
    if (!note) return;
    void runAction(
      async () => {
        await trpcClient.gmHelperNote.delete.mutate({
          id: note.id,
          expectedRevision: note.revision,
        });
        await queryClient.invalidateQueries(
          trpc.gmHelperNote.listForMap.queryOptions({ mapId })
        );
        toast.success(t`GM note deleted`);
        onClose();
      },
      t`Could not delete GM note`
    );
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}>
      <DialogContent
        showCloseButton={!pending}
        className={cn(
          'flex flex-col rounded-[24px_4px] border-0 bg-folio-paper text-folio-ink sm:max-w-xl',
          editing && 'max-h-[90dvh] overflow-hidden',
          !editing && note?.kind === 'text' && 'select-none'
        )}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (opener.current?.isConnected) opener.current.focus();
        }}>
        {editing ? (
          <DialogHeader className='shrink-0 pr-7'>
            <DialogTitle className='flex items-center gap-3 font-sans text-lg leading-snug'>
              {note ? t`Edit GM note` : t`Place GM note`}
            </DialogTitle>
            <DialogDescription>
              {t`Private to GMs. Reveal content using the player presentation actions.`}
            </DialogDescription>
          </DialogHeader>
        ) : (
          note && (
            <>
              <div className='flex shrink-0 items-start justify-between gap-4 pr-7'>
                <div className='flex min-w-0 items-center gap-3'>
                  <div className='min-w-0'>
                    <DialogTitle className='truncate font-sans text-lg leading-snug'>
                      {note.name}
                    </DialogTitle>
                    <DialogDescription className='text-folio-muted'>
                      {note.kind !== 'text' && note.description
                        ? note.description
                        : t`GM note · private`}
                    </DialogDescription>
                  </div>
                </div>
                <div className='flex shrink-0 items-center gap-1'>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant='ghost'
                        size='icon'
                        aria-label={t`Move`}
                        disabled={pending}
                        onClick={() => {
                          audioRef.current?.pause();
                          onMove(note);
                        }}>
                        <Move aria-hidden='true' className='size-4' />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{t`Move`}</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant='ghost'
                        size='icon'
                        aria-label={t`Edit`}
                        disabled={pending}
                        onClick={() => {
                          audioRef.current?.pause();
                          setEditing(true);
                          setSelection(null);
                        }}>
                        <Pencil aria-hidden='true' className='size-4' />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{t`Edit`}</TooltipContent>
                  </Tooltip>
                </div>
              </div>
              <Separator className='bg-folio-rule' />
            </>
          )
        )}
        {editing ? (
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
                        form.setFieldValue('file', null);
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
                    <form.AppField name='file'>
                      {(field) => {
                        const error = getFieldErrorMessage(field);
                        return (
                          <>
                            <Label htmlFor={field.name}>
                              {kind === 'image'
                                ? t`Picture file`
                                : t`Audio file`}
                            </Label>
                            <Input
                              id={field.name}
                              name={field.name}
                              key={kind}
                              type='file'
                              aria-invalid={!!error}
                              accept={
                                kind === 'image'
                                  ? 'image/jpeg,image/png,image/webp'
                                  : '.mp3,.wav,audio/mpeg,audio/wav,audio/x-wav'
                              }
                              onBlur={field.handleBlur}
                              onChange={(event) => {
                                void discardUpload();
                                field.handleChange(
                                  event.target.files?.[0] ?? null
                                );
                              }}
                            />
                            {error && (
                              <p
                                role='alert'
                                className='text-sm text-destructive'>
                                {error}
                              </p>
                            )}
                          </>
                        );
                      }}
                    </form.AppField>
                    <p className='text-xs text-folio-muted'>
                      {kind === 'image'
                        ? t`JPEG, PNG or WebP · up to 8 MB`
                        : t`MP3 or WAV · up to 16 MB`}
                    </p>
                    {file ? (
                      <p className='text-xs text-folio-muted'>
                        {file.name} · {t`Uploads when saved`}
                      </p>
                    ) : (
                      note && (
                        <p className='text-xs text-folio-muted'>{t`Leave the file empty to keep the current media.`}</p>
                      )
                    )}
                  </div>
                  {kind === 'image' && (
                    <form.AppField name='altText'>
                      {({ TextField }) => (
                        <TextField
                          label={t`Player-safe alt text`}
                          required={false}
                          maxLength={300}
                        />
                      )}
                    </form.AppField>
                  )}
                  {mediaSource && kind === 'image' && (
                    <img
                      alt={altText ?? ''}
                      className='mx-auto max-h-48 max-w-full object-contain'
                      src={mediaSource}
                    />
                  )}
                  {mediaSource && kind === 'audio' && (
                    <audio
                      aria-label={t`Audio preview for GM`}
                      controls
                      className='h-fit w-full'
                      src={mediaSource}
                    />
                  )}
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
        ) : (
          note && (
            <>
              <div
                className={cn(
                  'grid max-h-[70dvh] min-h-0 gap-4 overflow-y-auto pr-1',
                  note.kind === 'audio' && 'h-10 overflow-hidden'
                )}>
                {note.kind === 'text' ? (
                  <>
                    <NoteMarkdown
                      ref={setTextElement}
                      tabIndex={0}
                      source={note.textBody ?? ''}
                      noteId={note.id}
                      className='max-h-[45dvh] overflow-y-auto py-2 font-folio-display text-xl leading-9 select-text'
                    />
                    {(!!sessionId || !!selection?.text.trim()) && (
                      <div className='grid gap-2 border-t border-folio-rule pt-4'>
                        <p className='text-xs text-folio-muted'>
                          {selection?.text.trim() && sessionId
                            ? t`Players will see this excerpt:`
                            : t`Selected text:`}
                        </p>
                        {selection?.text.trim() && (
                          <blockquote className='max-h-32 overflow-auto border-l-2 border-folio-rule pl-3 text-sm whitespace-pre-wrap'>
                            {selection.text}
                          </blockquote>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {mediaQuery.isPending && (
                      <p
                        role='status'
                        className='text-sm text-folio-muted'>{t`Loading media…`}</p>
                    )}
                    {mediaQuery.isError ? (
                      <div
                        role='alert'
                        className='flex items-center gap-2 text-sm'>
                        <span>{t`Media could not be loaded.`}</span>
                        <Button
                          size='sm'
                          variant='outline'
                          onClick={() =>
                            mediaQuery.refetch()
                          }>{t`Retry`}</Button>
                      </div>
                    ) : note.kind === 'image' ? (
                      <img
                        alt={note.altText ?? ''}
                        className='mx-auto max-h-[55dvh] max-w-full object-contain'
                        src={mediaSource}
                      />
                    ) : (
                      <audio
                        ref={audioRef}
                        aria-label={t`Audio preview for GM`}
                        className='h-fit w-full'
                        controls
                        preload='metadata'
                        src={mediaSource}
                      />
                    )}
                  </>
                )}
              </div>
              <DialogFooter className='shrink-0 gap-3 border-t border-folio-rule pt-4'>
                {confirmDelete ? (
                  <>
                    <p className='mr-auto self-center text-sm'>{t`Delete this note?`}</p>
                    <Button
                      disabled={pending}
                      variant='outline'
                      onClick={() =>
                        setConfirmDelete(false)
                      }>{t`Cancel`}</Button>
                    <Button
                      disabled={pending}
                      variant='destructive'
                      onClick={deleteNote}>{t`Delete note`}</Button>
                  </>
                ) : (
                  <>
                    <Button
                      disabled={pending}
                      variant='ghost'
                      className='mr-auto text-destructive'
                      onClick={() => setConfirmDelete(true)}>
                      <Trash2 aria-hidden='true' className='size-4' />
                      {t`Delete`}
                    </Button>
                    {sessionId && (
                      <div className='flex flex-col items-end gap-2'>
                        <Button
                          disabled={
                            pending ||
                            !canPresent ||
                            (note.kind === 'text' && !selectionValid)
                          }
                          onClick={present}>
                          <Send aria-hidden='true' className='size-4' />
                          {note.kind === 'text'
                            ? t`Show selection to players`
                            : note.kind === 'image'
                              ? t`Show picture to players`
                              : t`Play for players`}
                        </Button>
                        {!canPresent && (
                          <p className='text-xs text-folio-muted'>{t`Share this map with the session before presenting its notes.`}</p>
                        )}
                      </div>
                    )}
                  </>
                )}
              </DialogFooter>
            </>
          )
        )}
      </DialogContent>
    </Dialog>
  );
}
