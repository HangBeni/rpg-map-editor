import { useLingui } from '@lingui/react/macro';
import { useSelector } from '@tanstack/react-form';
import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { Move, Pencil, Send, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
import { Button } from '@/components/ui/button';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { useUnsavedChangesBlocker } from '@/hooks/use-unsaved-changes-blocker';
import { cn } from '@/utils';
import { useAppForm } from '@/utils/form';
import { getGmHelperNoteFormDefaults } from '@/utils/gm-helper-note';

import { GmHelperNoteForm } from './gm-helper-note-form';
import { uploadGmHelperMedia } from './upload-gm-helper-media';
import { useGmNoteSelection } from './use-gm-note-selection';

export function GmHelperNoteDialog({
  mapId,
  sessionId,
  canPresent,
  note,
  initialPosition,
  onClose,
  onSaved,
  onMove,
  handleBoundsError,
}: {
  mapId: string;
  sessionId?: string;
  canPresent: boolean;
  note: GmHelperNote | null;
  initialPosition: { x: number; y: number } | null;
  onClose: () => void;
  onSaved: (note: GmHelperNote) => void;
  onMove: (note: GmHelperNote) => void;
  handleBoundsError: (error: unknown) => boolean;
}) {
  const { t } = useLingui();
  const { trpc, trpcClient, queryClient } = useRouteContext({
    from: '/_protected',
  });
  const [editing, setEditing] = useState(!note);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(true);
  const stagedAssets = useRef(new Map<File, string>());
  const opener = useRef<HTMLElement | null>(
    typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
  );
  const audioRef = useRef<HTMLAudioElement>(null);

  const mediaQuery = useQuery(
    trpc.gmHelperNote.getMedia.queryOptions(
      { id: note?.id ?? '' },
      {
        enabled: !!note && note.kind !== 'text',
        retry: false,
      }
    )
  );
  const { selection, setSelection, setTextElement } = useGmNoteSelection(
    note,
    editing
  );
  const selectionValid =
    !!selection?.text.trim() && selection.text.length <= 4000;

  const discardUpload = useCallback(async () => {
    const ids = [...stagedAssets.current.values()];
    stagedAssets.current.clear();
    // The server rejects removal if a note already references an asset.
    await Promise.all(
      ids.map((id) =>
        trpcClient.asset.remove.mutate({ id }).catch(() => undefined)
      )
    );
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
      if (mounted.current && !handleBoundsError(error))
        toast.error(errorMessage, {
          description: Error.isError(error) ? error.message : undefined,
        });
    } finally {
      busy.current = false;
      if (mounted.current) setPending(false);
      else await discardUpload();
    }
  };

  const close = async () => {
    if (busy.current) return;
    audioRef.current?.pause();
    await discardUpload();
    onClose();
  };

  const form = useAppForm({
    defaultValues: getGmHelperNoteFormDefaults(note),
    validators: { onSubmit: gmHelperNoteFormSchema },
    onSubmit: async ({
      value: {
        name,
        description,
        kind,
        textBody,
        altText,
        assetId: pickedAssetId,
        imageAssetIds: pickedImageIds,
        files,
      },
    }) => {
      await runAction(
        async () => {
          let assetId = pickedAssetId;
          let imageAssetIds = pickedImageIds;
          if (kind === 'image' && files && files.length > 0) {
            const newIds: string[] = [];
            for (const f of files) {
              newIds.push(
                await uploadGmHelperMedia(f, mapId, stagedAssets.current)
              );
              if (!mounted.current) return;
            }
            imageAssetIds = newIds;
          }
          if (kind === 'audio' && files?.[0]) {
            assetId = await uploadGmHelperMedia(
              files[0],
              mapId,
              stagedAssets.current
            );
            if (!mounted.current) return;
          }
          if (kind === 'image' && imageAssetIds.length === 0)
            throw new Error(t`Choose at least one picture first.`);
          if (kind === 'audio' && !assetId)
            throw new Error(t`Choose an audio file first.`);
          const content = {
            name: name.trim(),
            description: description?.trim() || null,
            textBody: kind === 'text' ? textBody : null,
            assetId: kind === 'audio' ? assetId : null,
            imageAssetIds: kind === 'image' ? imageAssetIds : [],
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
          const referenced = new Set([saved.assetId, ...saved.imageAssetIds]);
          for (const [file, id] of stagedAssets.current)
            if (referenced.has(id)) stagedAssets.current.delete(file);
          await discardUpload();
          form.reset(getGmHelperNoteFormDefaults(saved));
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
  const { files } = useSelector(form.store, (state) => state.values);
  const {
    blockerOpen,
    requestClose,
    cancel: cancelBlocker,
    confirm: confirmBlocker,
  } = useUnsavedChangesBlocker(() => editing && form.state.isDirty, close);
  const previewUrl = useObjectUrl(files?.[0] ?? undefined);
  const mediaSource =
    previewUrl ??
    mediaQuery.data?.url ??
    mediaQuery.data?.images?.[0]?.url ??
    undefined;

  const cancelEdit = () => {
    requestClose(async () => {
      if (!note) {
        close();
        return;
      }
      await discardUpload();
      form.reset();
      setEditing(false);
    });
  };

  const present = async () => {
    if (!note || !sessionId || !canPresent) return;
    await runAction(
      async () => {
        const input = {
          sessionId,
          helperNoteId: note.id,
          expectedRevision: note.revision,
        };
        if (note.kind === 'text' && selectionValid && selection) {
          await trpcClient.gmSessionCue.showText.mutate({
            ...input,
            selectionStart: selection.start,
            selectionEnd: selection.end,
            selectionBasis: 'reading-v1',
          });
        } else if (note.kind === 'image') {
          await trpcClient.gmSessionCue.showImage.mutate(input);
        } else if (note.kind === 'audio') {
          await trpcClient.gmSessionCue.playAudio.mutate(input);
        }

        await queryClient.invalidateQueries(
          trpc.gmSessionCue.getState.queryOptions({ sessionId })
        );

        onClose();

        toast.success(
          note.kind === 'audio'
            ? t`Player audio queued`
            : t`Presentation updated for players`
        );
      },
      t`Could not present this note`
    );
  };

  const deleteNote = async () => {
    if (!note) return;
    await runAction(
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
    <>
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open) requestClose();
        }}>
        <DialogContent
          showCloseButton={!pending}
          className={cn(
            'flex flex-col border-0 bg-folio-paper text-folio-ink sm:max-w-2xl',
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
                      <DialogTitle className='font-sans text-lg leading-snug'>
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
                            requestClose(() => onMove(note));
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
            <GmHelperNoteForm
              form={form}
              note={note}
              pending={pending}
              discardUpload={discardUpload}
              cancelEdit={cancelEdit}
              mediaSource={mediaSource}
              images={mediaQuery.data?.images}
            />
          ) : (
            note && (
              <>
                <div className='grid max-h-[70dvh] min-h-0 gap-4 overflow-y-auto pr-1'>
                  {note.kind === 'text' ? (
                    <>
                      <NoteMarkdown
                        ref={setTextElement}
                        tabIndex={0}
                        source={note.textBody ?? ''}
                        noteId={note.id}
                        className='max-h-[50dvh] overflow-y-auto py-2 font-folio-display text-xl leading-9 select-text'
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
                        <Carousel
                          key={note.id}
                          opts={{
                            loop: (mediaQuery.data?.images?.length ?? 0) > 1,
                          }}>
                          <CarouselContent>
                            {mediaQuery.data?.images?.map((img, i) => (
                              <CarouselItem key={i}>
                                <img
                                  alt={img.altText ?? ''}
                                  className='mx-auto max-h-[50svh] max-w-full object-contain'
                                  src={img.url ?? undefined}
                                />
                              </CarouselItem>
                            ))}
                          </CarouselContent>
                          {(mediaQuery.data?.images?.length ?? 0) > 1 && (
                            <>
                              <CarouselPrevious className='left-0 z-10 border-0' />
                              <CarouselNext className='right-0 z-10 border-0' />
                            </>
                          )}
                        </Carousel>
                      ) : (
                        <audio
                          ref={audioRef}
                          aria-label={t`Audio preview for GM`}
                          className='w-full'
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
      <BlockerDialog
        open={blockerOpen}
        onCancel={cancelBlocker}
        onProceed={confirmBlocker}
        title={t`Discard unsaved changes?`}
        confirmLabel={t`Discard changes`}
        destructive
      />
    </>
  );
}
