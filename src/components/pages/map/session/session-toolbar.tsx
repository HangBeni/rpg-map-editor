import { t } from '@lingui/core/macro';
import { useSelector } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import { useNavigate, useRouteContext } from '@tanstack/react-router';
import type { inferRouterOutputs } from '@trpc/server';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  Map as MapIcon,
  MapPlus,
  Presentation,
  Trash2,
  Users,
} from 'lucide-react';
import { useId, useRef, useState } from 'react';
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
  const { trpc, queryClient } = useRouteContext({ from: '/_protected' });
  const navigate = useNavigate();
  const mapListLabelId = useId();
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
  const viewedMapName = session.maps.find(
    (candidate) => candidate.id === mapId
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
    <div className='absolute top-15 left-1/2 z-40 flex -translate-x-1/2 flex-col items-center'>
      <Button
        type='button'
        variant='ghost'
        aria-controls='session-toolbar-body'
        aria-expanded={open}
        aria-label={open ? t`Hide session controls` : t`Show session controls`}
        className={cn(
          'h-6 w-12 border border-border bg-card text-muted-foreground hover:bg-card hover:text-foreground',
          open ? 'z-10 -mb-px rounded-t-md border-b-0' : 'rounded-md shadow-lg'
        )}
        onClick={() => {
          setMapsOpen(false);
          onOpenChange(!open);
        }}>
        {open ? (
          <ChevronUp className='size-3.5' />
        ) : (
          <ChevronDown className='size-3.5' />
        )}
      </Button>
      {open && (
        <div
          id='session-toolbar-body'
          className='flex max-w-[calc(100dvi-1.5rem)] items-center gap-1.5 rounded-lg border border-border bg-card p-1.5 shadow-lg max-md:[&>button]:min-h-11 max-md:[&>button]:min-w-11'>
          <div className='hidden min-w-0 items-center gap-2 pr-1 pl-1.5 md:flex'>
            <Users className='size-4 shrink-0 text-muted-foreground' />
            <span className='max-w-36 truncate text-sm font-medium'>
              {session.name}
            </span>
          </div>
          <div
            aria-hidden
            className='hidden h-5 w-px shrink-0 bg-border md:block'
          />
          <Popover open={mapsOpen} onOpenChange={setMapsOpen}>
            <PopoverTrigger asChild>
              <Button
                ref={mapListTrigger}
                type='button'
                variant='outline'
                size='sm'
                aria-label={t`Session maps`}
                className='max-w-40 min-w-0 shrink justify-between focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:max-w-52 [&>div]:min-w-0'
                onKeyDown={(event) => {
                  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')
                    return;
                  event.preventDefault();
                  setMapsOpen(true);
                }}>
                <MapIcon className='hidden text-muted-foreground md:block' />
                <span className='truncate'>{viewedMapName}</span>
                <ChevronDown className='size-3.5 text-muted-foreground' />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              aria-labelledby={mapListLabelId}
              align='start'
              collisionPadding={12}
              sideOffset={8}
              onOpenAutoFocus={(event) => {
                if (!viewedMapButton.current) return;
                event.preventDefault();
                viewedMapButton.current.focus();
              }}
              className='flex w-88 max-w-[calc(100dvi-1.5rem)] flex-col overflow-hidden p-0 shadow-lg motion-reduce:animate-none!'>
              <h2
                id={mapListLabelId}
                className='shrink-0 border-b px-3.5 py-2.5 text-sm font-semibold'>
                {t`Session maps`}
              </h2>
              <ul className='min-h-0 divide-y overflow-y-auto overscroll-contain px-1.5'>
                {session.maps.map((candidate) => {
                  const viewing = candidate.id === mapId;
                  const shared = candidate.id === sharedMapId;
                  return (
                    <li
                      key={candidate.id}
                      className={cn(
                        'flex items-stretch',
                        viewing && 'bg-accent/70'
                      )}>
                      <button
                        ref={viewing ? viewedMapButton : undefined}
                        type='button'
                        aria-current={viewing ? 'true' : undefined}
                        title={candidate.name}
                        className={cn(
                          'flex min-h-11 min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-sm hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring active:bg-accent',
                          viewing && 'font-medium'
                        )}
                        onKeyDown={(event) => {
                          if (
                            event.key !== 'ArrowUp' &&
                            event.key !== 'ArrowDown'
                          )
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
                        <span className='line-clamp-2 min-w-0 flex-1 wrap-anywhere'>
                          {candidate.name}
                        </span>
                        {shared && (
                          <span className='flex shrink-0 items-center gap-1.5 text-xs font-medium text-success'>
                            <Eye className='size-3.5' />
                            {t`Shared`}
                          </span>
                        )}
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
              <form.Form
                form={form}
                className='grid gap-4'
                submitDisabled={adding}>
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
          <Button
            type='button'
            variant='outline'
            size='sm'
            aria-label={t`Presentation`}
            onClick={() =>
              window.open(
                `/session-screen/${encodeURIComponent(session.id)}`,
                '_blank',
                'popup,noopener,width=1280,height=800'
              )
            }>
            <Presentation />
            <span className='hidden md:inline'>{t`Presentation`}</span>
          </Button>
          {inSync ? (
            <span
              className='rounded-full bg-success/10 p-2 text-success'
              title={t`Shared`}>
              <Eye className='size-3.5' />
            </span>
          ) : (
            <Button
              type='button'
              size='sm'
              aria-label={switching ? t`Sharing…` : t`Share`}
              disabled={switching}
              onClick={handleShare}>
              <Eye />
              <span className='hidden md:inline'>
                {switching ? t`Sharing…` : t`Share`}
              </span>
            </Button>
          )}
          <SharePopover mapId={mapId} sessionId={session.id} />
        </div>
      )}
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
    </div>
  );
}
