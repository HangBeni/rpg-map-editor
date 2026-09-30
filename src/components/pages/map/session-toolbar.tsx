import { t } from '@lingui/core/macro';
import { useMutation } from '@tanstack/react-query';
import { useNavigate, useRouteContext } from '@tanstack/react-router';
import type { inferRouterOutputs } from '@trpc/server';
import { ChevronDown, ChevronUp, Eye, MapPlus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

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
import type { AppRouter } from '@/trpc/routers';

import { SharePopover } from './share-popover';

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
  const [sourceMapId, setSourceMapId] = useState('');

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
  const handleNavigate = (nextMapId: string) => {
    if (nextMapId === mapId) return;
    void goToMap(nextMapId);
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
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  const handleAdd = async () => {
    if (!sourceMapId) return;
    try {
      const added = await addMap({ sessionId: session.id, sourceMapId });
      await queryClient.invalidateQueries(
        trpc.gameSession.get.queryOptions({ sessionId: session.id })
      );
      setSourceMapId('');
      setAddOpen(false);
      await goToMap(added.mapId);
    } catch (error) {
      toast.error(t`Could not add map`, {
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  return (
    <div className='absolute top-14 left-1/2 z-40 flex -translate-x-1/2 flex-col items-center'>
      <Button
        type='button'
        variant='ghost'
        aria-controls='session-toolbar-body'
        aria-expanded={open}
        aria-label={open ? t`Hide session controls` : t`Show session controls`}
        className='h-6 w-12 rounded-b-md border border-t-0 border-zinc-800 bg-[#111418] text-zinc-300 shadow-lg hover:bg-zinc-800 hover:text-zinc-100'
        onClick={() => onOpenChange(!open)}>
        {open ? (
          <ChevronUp className='size-4' />
        ) : (
          <ChevronDown className='size-4' />
        )}
      </Button>
      {open ? (
        <div
          id='session-toolbar-body'
          className='flex items-center gap-2 rounded-xl border border-zinc-800 bg-[#111418] px-3 py-2 text-zinc-200 shadow-lg'>
          <span className='max-w-40 truncate text-sm font-medium'>
            {session.name}
          </span>
          <Select
            value={mapId}
            onValueChange={(value) => handleNavigate(value)}>
            <SelectTrigger
              aria-label={t`Switch map`}
              size='sm'
              className='w-fit min-w-32 border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'>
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
              setAddOpen(next);
              if (!next) setSourceMapId('');
            }}>
            <Button
              type='button'
              variant='outline'
              className='border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
              onClick={() => setAddOpen(true)}>
              <MapPlus />
              {t`Add map`}
            </Button>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t`Add map to session`}</DialogTitle>
                <DialogDescription>
                  {t`Pick a saved map to copy into this session.`}
                </DialogDescription>
              </DialogHeader>
              <SessionMapPicker
                value={sourceMapId}
                onChange={setSourceMapId}
                disabled={adding}
              />
              <Button
                type='button'
                disabled={adding || !sourceMapId}
                onClick={() => void handleAdd()}>
                {adding ? t`Adding…` : t`Add map`}
              </Button>
            </DialogContent>
          </Dialog>
          {inSync ? (
            <span className='flex items-center gap-1.5 rounded-md border border-emerald-900/60 bg-emerald-950/40 px-2.5 py-2 text-xs font-medium text-emerald-300'>
              <Eye className='size-3.5' />
              {t`Shown to players`}
            </span>
          ) : (
            <Button
              type='button'
              variant='outline'
              disabled={switching}
              className='border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
              onClick={() => void handleShare()}>
              <Eye />
              {switching ? t`Sharing…` : t`Share`}
            </Button>
          )}
          <SharePopover mapId={mapId} sessionId={session.id} />
        </div>
      ) : null}
    </div>
  );
}
