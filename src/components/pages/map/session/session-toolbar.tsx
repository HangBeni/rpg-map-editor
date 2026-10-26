import { t } from '@lingui/core/macro';
import { useSelector } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import { useNavigate, useRouteContext } from '@tanstack/react-router';
import type { inferRouterOutputs } from '@trpc/server';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  MapPlus,
  Presentation,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
import { SessionMapPicker } from '@/components/pages/dashboard/session-map-picker';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
  const [addOpen, setAddOpen] = useState(false);

  const { mutateAsync: switchMap, isPending: switching } = useMutation(
    trpc.gameSession.switchMap.mutationOptions()
  );
  const { mutateAsync: addMap, isPending: adding } = useMutation(
    trpc.gameSession.addMap.mutationOptions()
  );

  const sharedMapId = session.currentMapId;
  const inSync = mapId === sharedMapId;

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
        onClick={() => onOpenChange(!open)}>
        {open ? (
          <ChevronUp className='size-3.5' />
        ) : (
          <ChevronDown className='size-3.5' />
        )}
      </Button>
      {open && (
        <div
          id='session-toolbar-body'
          className='flex max-w-[calc(100vw-1.5rem)] animate-in items-center gap-1.5 overflow-x-auto overscroll-x-contain rounded-lg border border-border bg-card p-1.5 shadow-lg duration-150 fade-in-0 zoom-in-95 md:overflow-visible [&_button]:min-h-11 md:[&_button]:min-h-0'>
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
          <Select
            value={mapId}
            onValueChange={(value) => handleNavigate(value)}>
            <SelectTrigger
              aria-label={t`Switch map`}
              size='sm'
              className='w-32 shrink-0 md:w-fit md:min-w-32'>
              <SelectValue placeholder={t`Switch map`} />
            </SelectTrigger>
            <SelectContent>
              {session.maps.map((map) => (
                <SelectItem key={map.id} value={map.id}>
                  {map.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
            <Button
              type='button'
              variant='outline'
              size='sm'
              aria-label={t`Add map`}
              onClick={() => setAddOpen(true)}>
              <MapPlus />
              <span className='hidden md:inline'>{t`Add map`}</span>
            </Button>
            <DialogContent>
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
            <span className='rounded-full bg-success/10 p-2 text-success'>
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
