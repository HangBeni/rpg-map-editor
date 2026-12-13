import { useLingui } from '@lingui/react/macro';
import { useSelector } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import { useNavigate, useRouteContext } from '@tanstack/react-router';
import type { inferRouterOutputs } from '@trpc/server';
import {
  BookOpen,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Map as MapIcon,
  MapPlus,
  Presentation,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
import { SessionMapPicker } from '@/components/pages/dashboard/session-map-picker';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useUnsavedChangesBlocker } from '@/hooks/use-unsaved-changes-blocker';
import type { AppRouter } from '@/trpc/routers';
import { cn } from '@/utils';
import { useAppForm } from '@/utils/form';

import { SharePopover } from '../shared/share-popover';

type SessionData = inferRouterOutputs<AppRouter>['gameSession']['get'];

export function SessionToolbar({
  session,
  mapId,
  open,
  onOpenChange,
}: {
  session: SessionData;
  mapId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useLingui();
  const { trpc, queryClient } = useRouteContext({ from: '/_protected' });
  const navigate = useNavigate();
  const mapListTrigger = useRef<HTMLButtonElement>(null);
  const viewedMapButton = useRef<HTMLButtonElement>(null);
  const [mapsOpen, setMapsOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<
    SessionData['maps'][number] | null
  >(null);

  const { mutateAsync: switchMap, isPending: switching } = useMutation(
    trpc.gameSession.switchMap.mutationOptions()
  );
  const { mutateAsync: addMap, isPending: adding } = useMutation(
    trpc.gameSession.addMap.mutationOptions()
  );
  const removeMap = useMutation(
    trpc.gameSession.removeMap.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries(
          trpc.gameSession.get.queryOptions({ sessionId: session.id })
        );
        setRemoveTarget(null);
      },
    })
  );

  const sharedMapId = session.currentMapId;
  const inSync = mapId === sharedMapId;
  const sharedMapName = session.maps.find(
    (candidate) => candidate.id === sharedMapId
  )?.name;

  const goToMap = (nextMapId: string) =>
    navigate({
      to: '/session/$sessionId',
      params: { sessionId: session.id },
      search: { map: nextMapId },
    });

  // GM navigation only moves the GM's own view; it never touches the shared map.
  const handleNavigate = async (nextMapId: string) => {
    if (nextMapId === mapId) return;
    await goToMap(nextMapId);
  };

  // Sharing is the only action that moves players/viewers: it sets the shared map.
  const handleShare = async () => {
    try {
      await switchMap({ sessionId: session.id, mapId });
      await queryClient.invalidateQueries(
        trpc.gameSession.get.queryOptions({ sessionId: session.id })
      );
    } catch (error) {
      toast.error(t`Could not share map`, {
        description: Error.isError(error) ? error.message : undefined,
      });
    }
  };

  const form = useAppForm({
    defaultValues: { sourceMapId: '' },
    onSubmit: async ({ value: { sourceMapId } }) => {
      if (adding || !sourceMapId) return;
      try {
        const added = await addMap({ sessionId: session.id, sourceMapId });
        await queryClient.invalidateQueries(
          trpc.gameSession.get.queryOptions({ sessionId: session.id })
        );
        form.reset();
        setAddOpen(false);
        await goToMap(added.mapId);
      } catch (error) {
        toast.error(t`Could not add map`, {
          description: Error.isError(error) ? error.message : undefined,
        });
      }
    },
  });
  const sourceMapId = useSelector(
    form.store,
    (state) => state.values.sourceMapId
  );
  const formDirty = useSelector(form.store, (state) => state.isDirty);
  const {
    blockerOpen,
    requestClose,
    cancel: cancelBlocker,
    confirm: confirmBlocker,
  } = useUnsavedChangesBlocker(
    () => formDirty,
    () => {
      setAddOpen(false);
      form.reset();
    }
  );

  return (
    <section
      className='session-command flex min-w-0 items-center gap-1 px-2 sm:gap-2'
      aria-label={session.name}
      data-token-drag-cancel-zone='true'>
      <Popover open={mapsOpen} onOpenChange={setMapsOpen}>
        <PopoverTrigger asChild>
          <Button
            ref={mapListTrigger}
            type='button'
            variant='ghost'
            aria-label={t`Session maps`}
            title={session.name}
            className='h-11 min-w-0 gap-1 border border-border bg-card px-2 text-sm sm:max-w-52 sm:px-3 [&>div]:min-w-0 [&>div]:gap-1.5'
            onKeyDown={(event) => {
              if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
              event.preventDefault();
              setMapsOpen(true);
            }}>
            <BookOpen className='size-4 text-primary max-[360px]:hidden' />
            <span className='hidden truncate sm:inline'>{session.name}</span>
            <span className='sm:hidden'>{t`Maps`}</span>
            <ChevronDown className='size-3.5 text-muted-foreground' />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          aria-label={t`Session maps`}
          align='start'
          collisionPadding={12}
          sideOffset={8}
          onOpenAutoFocus={(event) => {
            if (!viewedMapButton.current) return;
            event.preventDefault();
            viewedMapButton.current.focus();
            viewedMapButton.current.scrollIntoView({ block: 'nearest' });
          }}
          className='flex w-96 max-w-[calc(100dvi-1.5rem)] flex-col overflow-hidden p-0 shadow-lg motion-reduce:animate-none!'>
          <div className='shrink-0 border-b border-border bg-sidebar px-4 py-3 [@media(max-height:440px)]:hidden'>
            <h2 className='flex items-center gap-2 text-sm font-semibold'>
              <BookOpen className='size-4 text-primary' />
              {t`Session maps`}
              <span className='ml-auto text-xs text-muted-foreground tabular-nums'>
                {session.maps.length}
              </span>
            </h2>
            <p
              className='mt-1 truncate text-sm text-muted-foreground'
              title={session.name}>
              {session.name}
            </p>
          </div>
          <ul className='min-h-0 divide-y overflow-y-auto overscroll-contain px-1.5'>
            {session.maps.map((candidate) => {
              const viewing = candidate.id === mapId;
              const shared = candidate.id === sharedMapId;
              return (
                <li
                  key={candidate.id}
                  className={cn(
                    'flex items-stretch',
                    viewing && 'bg-primary/10'
                  )}>
                  <button
                    ref={viewing ? viewedMapButton : undefined}
                    type='button'
                    aria-current={viewing ? 'true' : undefined}
                    title={candidate.name}
                    className={cn(
                      'flex min-h-14 min-w-0 flex-1 items-center gap-2.5 px-2 py-2 text-left text-sm hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring active:bg-accent',
                      viewing && 'font-medium'
                    )}
                    onKeyDown={(event) => {
                      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')
                        return;
                      event.preventDefault();
                      const row = event.currentTarget.parentElement;
                      const nextRow =
                        event.key === 'ArrowDown'
                          ? row?.nextElementSibling
                          : row?.previousElementSibling;
                      nextRow?.querySelector('button')?.focus();
                    }}
                    onClick={() => {
                      setMapsOpen(false);
                      void handleNavigate(candidate.id);
                    }}>
                    {viewing ? (
                      <Check className='size-4 shrink-0 text-primary' />
                    ) : (
                      <MapIcon className='size-4 shrink-0 text-muted-foreground' />
                    )}
                    <span className='min-w-0 flex-1'>
                      <span className='line-clamp-2 wrap-anywhere'>
                        {candidate.name}
                      </span>
                      {(viewing || shared) && (
                        <span className='mt-0.5 flex flex-wrap items-center gap-x-3 text-xs'>
                          {viewing && (
                            <span className='font-semibold text-primary'>{t`Your view`}</span>
                          )}
                          {shared && (
                            <span className='flex items-center gap-1 font-semibold text-success'>
                              <Eye className='size-3.5' />
                              {t`Shared`}
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                  </button>
                  {!!sharedMapId && !shared && (
                    <button
                      type='button'
                      aria-label={t`Remove ${candidate.name} from session`}
                      title={t`Remove map`}
                      className='grid w-11 shrink-0 place-items-center text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring active:bg-destructive/20'
                      onClick={() => {
                        removeMap.reset();
                        setMapsOpen(false);
                        setRemoveTarget(candidate);
                      }}>
                      <Trash2 className='size-4' />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <div className='shrink-0 border-t p-1.5'>
            <p className='px-2 pt-1 pb-1.5 text-xs leading-5 text-muted-foreground [@media(max-height:440px)]:hidden'>{t`Opening a map changes only your view.`}</p>
            <button
              type='button'
              className='flex min-h-11 w-full items-center gap-2.5 px-2 text-left text-sm font-medium hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring active:bg-accent'
              onClick={() => {
                setMapsOpen(false);
                setAddOpen(true);
              }}>
              <MapPlus className='size-4 text-primary' />
              {t`Add map`}
            </button>
          </div>
        </PopoverContent>
      </Popover>
      <Dialog
        open={addOpen}
        onOpenChange={(next) => {
          if (next) {
            setAddOpen(true);
            return;
          }
          if (adding) return;
          requestClose();
        }}>
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            mapListTrigger.current?.focus();
          }}>
          <DialogHeader>
            <DialogTitle>{t`Add map to session`}</DialogTitle>
            <DialogDescription>
              {t`Pick a saved map to copy into this session.`}
            </DialogDescription>
          </DialogHeader>
          <form.Form form={form} className='grid gap-4' submitDisabled={adding}>
            <form.AppField name='sourceMapId'>
              {(field) => (
                <SessionMapPicker
                  value={field.state.value}
                  onChange={field.handleChange}
                  disabled={adding}
                />
              )}
            </form.AppField>
            <form.SubmitButton disabled={adding || !sourceMapId}>
              {adding ? t`Adding…` : t`Add map`}
            </form.SubmitButton>
          </form.Form>
        </DialogContent>
      </Dialog>
      <div
        role='status'
        className={cn(
          'mr-auto flex min-w-0 items-center gap-1.5 px-1 text-xs font-semibold max-[360px]:gap-1 max-[360px]:px-0.5 sm:px-2 sm:text-sm',
          inSync ? 'text-success' : 'text-warning'
        )}>
        {inSync ? (
          <Eye className='size-4 shrink-0' />
        ) : (
          <EyeOff className='size-4 shrink-0 max-sm:hidden' />
        )}
        <div className='min-w-0'>
          <div>{inSync ? t`Shared` : t`Preview`}</div>
          {!inSync && sharedMapName && (
            <p
              className='max-w-40 truncate text-xs font-normal text-muted-foreground xl:max-w-52'
              title={sharedMapName}>
              <span className='max-sm:sr-only'>{t`Players see ${sharedMapName}`}</span>
              <span aria-hidden='true' className='sm:hidden'>
                <Eye className='mr-1 inline size-3 text-success' />
                {sharedMapName}
              </span>
            </p>
          )}
        </div>
      </div>
      {!inSync && (
        <Button
          type='button'
          className='mr-1 h-11 px-2 sm:mr-0 sm:px-3'
          aria-label={switching ? t`Sharing…` : t`Show to players`}
          disabled={switching}
          onClick={handleShare}>
          <span className='sm:hidden'>{t`Share`}</span>
          <span className='hidden sm:inline'>
            {switching ? t`Sharing…` : t`Show to players`}
          </span>
        </Button>
      )}
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild>
          <Button
            type='button'
            size='icon'
            variant='ghost'
            className='size-11 border border-border bg-transparent aria-expanded:bg-accent'
            aria-label={
              open ? t`Hide session controls` : t`Show session controls`
            }
            title={t`Session controls`}>
            <SlidersHorizontal className='size-4' />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align='end'
          sideOffset={10}
          collisionPadding={12}
          aria-label={t`Session controls`}
          className='w-80 space-y-3 p-3'>
          <h2 className='truncate font-semibold' title={session.name}>
            {session.name}
          </h2>
          {sharedMapName && (
            <p className='flex items-start gap-2 text-sm text-muted-foreground'>
              <Eye className='mt-0.5 size-4 shrink-0 text-success' />
              <span className='wrap-anywhere'>{t`Players see ${sharedMapName}`}</span>
            </p>
          )}
          <div className='flex flex-wrap gap-2'>
            <Button
              type='button'
              variant='outline'
              className='min-h-11 flex-1'
              onClick={() =>
                window.open(
                  `/session-screen/${encodeURIComponent(session.id)}`,
                  '_blank',
                  'popup,noopener,width=1280,height=800'
                )
              }>
              <Presentation />
              {t`Presentation`}
            </Button>
            <SharePopover mapId={mapId} sessionId={session.id} />
          </div>
        </PopoverContent>
      </Popover>
      <Dialog
        open={!!removeTarget}
        onOpenChange={(next) => {
          if (!next && !removeMap.isPending) setRemoveTarget(null);
        }}>
        <DialogContent
          role='alertdialog'
          aria-busy={removeMap.isPending}
          showCloseButton={false}
          className='gap-4 motion-reduce:animate-none! sm:max-w-sm'
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            mapListTrigger.current?.focus();
          }}>
          <DialogHeader className='pr-0 text-left'>
            <DialogTitle>{t`Remove map from session?`}</DialogTitle>
            <DialogDescription className='wrap-anywhere'>
              {removeTarget &&
                t`This permanently deletes the session copy of ${removeTarget.name} and any changes made to it.`}
            </DialogDescription>
          </DialogHeader>
          {removeMap.isError && (
            <p role='alert' className='text-sm text-destructive'>
              {removeMap.error.message}
            </p>
          )}
          <DialogFooter className='flex-row justify-end [&>button]:min-h-11 [&>button]:focus-visible:outline-2 [&>button]:focus-visible:outline-offset-2 [&>button]:focus-visible:outline-ring sm:[&>button]:min-h-0'>
            <Button
              type='button'
              variant='outline'
              className='disabled:pointer-events-auto disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground'
              disabled={removeMap.isPending}
              onClick={() => setRemoveTarget(null)}>
              {t`Cancel`}
            </Button>
            <Button
              type='button'
              variant='destructive'
              className='min-w-30 disabled:pointer-events-auto disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground'
              disabled={removeMap.isPending}
              onClick={() => {
                if (removeTarget)
                  removeMap.mutate({
                    sessionId: session.id,
                    mapId: removeTarget.id,
                  });
              }}>
              {removeMap.isPending ? t`Removing…` : t`Remove map`}
            </Button>
          </DialogFooter>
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
    </section>
  );
}
