import { useLingui } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { LoaderCircle } from 'lucide-react';
import { useState } from 'react';

import BlockerDialog from '@/components/blocker-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import { useUnsavedChangesBlocker } from '@/hooks/use-unsaved-changes-blocker';

import { BuildPlanEditor } from './bill-of-materials-editor';

export function BillOfMaterialsDialog({
  mapId,
  name,
  map,
  onClose,
}: {
  mapId: string;
  name: string;
  map: MapWithChunks;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const { trpc } = useRouteContext({ from: '/_protected' });
  const query = useQuery(trpc.billOfMaterials.get.queryOptions({ mapId }));
  const [dirty, setDirty] = useState(false);
  const {
    blockerOpen,
    requestClose,
    cancel: cancelBlocker,
    confirm: confirmBlocker,
  } = useUnsavedChangesBlocker(() => dirty, onClose);
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}>
      <DialogContent
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          requestClose();
        }}
        onPointerDownOutside={(event) => {
          event.preventDefault();
          requestClose();
        }}
        className='flex h-[96dvh] max-h-[96dvh] flex-col gap-3 overflow-y-auto p-3 min-[900px]:overflow-hidden sm:max-w-[96vw] sm:p-5 2xl:max-w-360'>
        <DialogHeader className='shrink-0 pr-6 text-left'>
          <DialogTitle className='flex flex-wrap items-center gap-2'>
            {name}
            <span className='text-sm font-normal text-muted-foreground'>
              / {t`Bill of materials`}
            </span>
          </DialogTitle>
          <DialogDescription>{t`Regions, dimensions and quantities.`}</DialogDescription>
        </DialogHeader>
        {query.isError && (
          <div role='alert' className='space-y-3 py-8 text-sm text-destructive'>
            <p>{query.error.message}</p>
            <Button
              type='button'
              variant='outline'
              onClick={() => query.refetch()}>{t`Retry`}</Button>
          </div>
        )}
        {query.isPending && (
          <div className='flex flex-1 items-center justify-center'>
            <LoaderCircle
              aria-label={t`Loading`}
              className='size-5 animate-spin text-muted-foreground'
            />
          </div>
        )}
        {query.data && (
          <BuildPlanEditor
            mapId={mapId}
            name={name}
            initial={query.data.plan}
            latestVersion={query.data.plan.version}
            map={map}
            modelAssets={query.data.modelAssets}
            onDirtyChange={setDirty}
            onClose={requestClose}
          />
        )}
        <BlockerDialog
          open={blockerOpen}
          onCancel={cancelBlocker}
          onProceed={confirmBlocker}
          title={t`Discard unsaved changes?`}
          confirmLabel={t`Discard changes`}
          destructive
        />
      </DialogContent>
    </Dialog>
  );
}
