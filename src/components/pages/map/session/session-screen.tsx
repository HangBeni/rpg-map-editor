import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { useLingui } from '@lingui/react/macro';
import { useQuery, useMutation, CancelledError } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useSubscription } from '@trpc/tanstack-react-query';
import { useEffect, useState, useCallback, useRef } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { useMapBoundsError } from '@/hooks/use-map-bounds-error';
import { useMapDragHover } from '@/hooks/use-map-drag-hover';
import { getAudioPeerId } from '@/utils/audio-peer';
import {
  isMapPlacementWithinBounds,
  MAP_BOUNDS_ERROR,
} from '@/utils/map-bounds';
import { getHiddenFogTiles, isTokenVisibleThroughFog } from '@/utils/map-fog';
import type { GridBounds } from '@/utils/map-grid';
import { getRefetchMapId, RefetchChannel } from '@/utils/refetch-channels';
import {
  getTokenGridSize,
  materializePlacedToken,
} from '@/utils/token-instance';

import { MapCanvas } from '../canvas/map-canvas';
import { useMapCamera } from '../canvas/use-map-camera';
import { useMapEditorTileData } from '../editor/use-map-editor-tile-data';
import { MapBoundsDialog } from '../shared/map-bounds-dialog';
import { GmSessionPresentation } from './gm-session-presentation';
import { sessionStreamHandlers } from './session-stream';

const disableFeature = () => {};
export function SessionScreen({ sessionId }: { sessionId: string }) {
  const { t } = useLingui();
  const { boundsErrorOpen, handleBoundsError, closeBoundsError } =
    useMapBoundsError();
  const { trpc, queryClient } = useRouteContext({
    from: '/_protected',
  });
  const options = trpc.sessionScreen.getState.queryOptions({ sessionId });
  const streamReady = useRef(false);
  const refreshStream = useRef<(channel: string | null) => void>(() => {});
  const disconnectStream = useRef<() => void>(() => {});
  const query = useQuery({
    ...options,
    retry: false,
    // The `sessionScreen.listen` subscription keeps this query fresh in real time
    // (its `onData` handler refetches with `staleTime: 0`), so refetching on window
    // focus is redundant and makes the screen reload every time the tab regains
    // focus. Keep `refetchOnReconnect` for real network recovery (offline -> online).
    refetchOnReconnect: 'always',
  });
  const [connected, setConnected] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [grid, setGrid] = useState(true);
  const [range, setRange] = useState<GridBounds | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const { viewRequest: view, fit } = useMapCamera();
  const [expiredAt, setExpiredAt] = useState<number | null>(null);
  const refetch = query.refetch;
  const state = query.data;
  const map = state?.map;
  const drag = useMapDragHover();
  const dragStart = useRef<{
    id: string;
    mapId: string;
    version: number;
  } | null>(null);
  const { finishDrag } = drag;
  const onViewportChange = useCallback(
    (next: GridBounds) =>
      setRange((previous) =>
        previous &&
        previous.minX === next.minX &&
        previous.minY === next.minY &&
        previous.maxX === next.maxX &&
        previous.maxY === next.maxY
          ? previous
          : next
      ),
    []
  );
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } })
  );
  useEffect(() => {
    let active = true;
    streamReady.current = false;
    // oxlint-disable-next-line react/set-state-in-effect -- intentional reset on resubscribe
    setConnected(false);
    let generation = 0;
    let refreshing = false;
    let refreshRequested = false;
    let stateRequested = false;
    let chunksRequested = false;
    let presentationRequested = false;
    const refresh = async (channel: string | null) => {
      const mapId = channel && getRefetchMapId(channel);
      const isChunks = !!mapId && channel === RefetchChannel.mapChunks(mapId);
      const isPresentation =
        !!mapId && channel === RefetchChannel.mapGmPresentation(mapId);
      refreshRequested = true;
      stateRequested ||= channel === null || (!isChunks && !isPresentation);
      chunksRequested ||=
        channel === null || isChunks || channel === RefetchChannel.tileLibrary;
      presentationRequested ||= channel === null || isPresentation;
      if (refreshing) return;
      refreshing = true;
      while (active && refreshRequested) {
        refreshRequested = false;
        const refreshState = stateRequested;
        let refreshChunks = chunksRequested;
        let refreshPresentation = presentationRequested;
        stateRequested = chunksRequested = presentationRequested = false;
        const currentGeneration = generation;
        try {
          const previousMapId = queryClient.getQueryData(options.queryKey)?.map
            .id;
          const updated = refreshState
            ? await queryClient.query(
                trpc.sessionScreen.getState.queryOptions(
                  { sessionId },
                  {
                    staleTime: 0,
                  }
                )
              )
            : undefined;
          if (updated && updated.map.id !== previousMapId) {
            refreshChunks = true;
            refreshPresentation = true;
          }
          if (active && currentGeneration === generation)
            setConnected(streamReady.current && navigator.onLine);
        } catch (error) {
          // Superseded refetches and optimistic moves intentionally cancel reads.
          const errorIsCancelled = error instanceof CancelledError;
          if (active && !errorIsCancelled) setConnected(false);
        }
        if (active && refreshChunks)
          await queryClient.invalidateQueries({
            queryKey: trpc.sessionScreen.getChunks.pathKey(),
          });
        if (active && refreshPresentation)
          await queryClient.invalidateQueries(
            trpc.gmSessionCue.getState.queryOptions({ sessionId })
          );
      }
      refreshing = false;
    };
    refreshStream.current = (channel) => void refresh(channel);
    const disconnect = () => {
      generation++;
      setConnected(false);
    };
    disconnectStream.current = disconnect;
    window.addEventListener('offline', disconnect);
    return () => {
      active = false;
      streamReady.current = false;
      refreshStream.current = () => {};
      disconnectStream.current = () => {};
      window.removeEventListener('offline', disconnect);
      queryClient.removeQueries({
        queryKey: trpc.sessionScreen.getState.queryKey({ sessionId }),
      });
    };
    // options.queryKey is derived from sessionId, which is already a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, queryClient, trpc]);

  // oxlint-disable react/refs -- refs are only read when the callbacks fire
  const subscription = useSubscription(
    trpc.sessionScreen.listen.subscriptionOptions(
      { sessionId, clientId: getAudioPeerId() },
      sessionStreamHandlers(
        streamReady,
        (channel) => refreshStream.current(channel),
        () => disconnectStream.current()
      )
    )
  );
  // oxlint-enable react/refs

  useEffect(() => {
    if (query.isSuccess) setConnected(streamReady.current && navigator.onLine);
  }, [query.dataUpdatedAt, query.isSuccess]);

  useEffect(() => {
    if (!state) return;
    const timer = setTimeout(
      async () => {
        setExpiredAt(query.dataUpdatedAt);
        setConnected(false);
        await refetch();
      },
      Math.max(0, state.expiresInMs - (Date.now() - query.dataUpdatedAt))
    );
    return () => clearTimeout(timer);
  }, [state, query.dataUpdatedAt, refetch]);

  useEffect(() => {
    finishDrag();
  }, [map?.id, finishDrag]);

  const lastChunkMapId = useRef<string | null>(null);
  // oxlint-disable react/refs -- ref reads only feed the placeholderData callback TanStack Query invokes
  const reusePreviousChunks = lastChunkMapId.current === map?.id;
  const chunks = useQuery(
    trpc.sessionScreen.getChunks.queryOptions(
      {
        sessionId,
        mapId: map?.id ?? '',
        ...(range ?? { minX: 0, minY: 0, maxX: 0, maxY: 0 }),
      },
      {
        placeholderData: (previousData) =>
          reusePreviousChunks ? previousData : undefined,
        enabled: !!map && !!range && connected && !!state?.showTiles,
      }
    )
  );
  // oxlint-enable react/refs

  useEffect(() => {
    if (chunks.isSuccess) lastChunkMapId.current = map?.id ?? null;
  }, [chunks.dataUpdatedAt, chunks.isSuccess, map?.id]);

  const { cells, tileAssetUrls } = useMapEditorTileData({
    activeTile: null,
    map,
    chunks: chunks.data?.chunks,
    chunkAssetUrls: chunks.data?.tileAssetUrls,
    loadTiles: !!state?.showTiles,
  });

  const move = useMutation(
    trpc.sessionScreen.moveToken.mutationOptions({
      onMutate: async (input) => {
        await queryClient.cancelQueries(options);
        const previous = queryClient.getQueryData(options.queryKey);
        queryClient.setQueryData(
          options.queryKey,
          (current) =>
            current && {
              ...current,
              tokens: current.tokens.map((token) =>
                token.id === input.id
                  ? { ...token, posX: input.posX, posY: input.posY }
                  : token
              ),
            }
        );
        return { previous };
      },
      onError: (error, _input, context) => {
        if (context?.previous)
          queryClient.setQueryData(options.queryKey, context.previous);
        if (!handleBoundsError(error)) toast.error(error.message);
      },
      onSettled: async () => {
        await query.refetch();
      },
    })
  );

  const tokens =
    state?.tokens
      .filter((token) =>
        isTokenVisibleThroughFog(token, getHiddenFogTiles(state.map.fogGroups))
      )
      .map((token) =>
        materializePlacedToken(
          token,
          state.templates.find((template) => template.id === token.templateId)
        )
      ) ?? [];

  if (query.isError || expiredAt === query.dataUpdatedAt)
    return (
      <div className='grid min-h-dvh place-content-center gap-4'>
        <p>{t`Session not available`}</p>
        <Button onClick={() => window.location.reload()}>{t`Retry`}</Button>
      </div>
    );

  if (!state || !map || !connected)
    return (
      <div className='grid min-h-dvh place-content-center gap-4'>
        <p>{t`Connecting to table screen…`}</p>
        {(subscription.status === 'error' ||
          subscription.status === 'idle') && (
          <Button onClick={subscription.reset}>{t`Reconnect`}</Button>
        )}
      </div>
    );

  const preview = drag.movementPreview;
  const previewInvalid =
    !!preview &&
    drag.activeDragData?.kind === 'token-instance' &&
    !isMapPlacementWithinBounds(
      map,
      preview.to.x,
      preview.to.y,
      drag.activeDragData.gridSize
    );

  return (
    <div className='relative flex h-dvh flex-col'>
      <div className='z-50 flex flex-wrap items-center gap-2 p-2'>
        <Button onClick={fit}>{t`Fit map`}</Button>
        <Button onClick={() => setGrid(!grid)}>{t`Grid`}</Button>
        <Button
          onClick={async () => {
            try {
              if (document.fullscreenElement) await document.exitFullscreen();
              else await document.documentElement.requestFullscreen();
            } catch (error) {
              toast.error(
                Error.isError(error) ? error.message : t`Fullscreen unavailable`
              );
            }
          }}>{t`Fullscreen`}</Button>
      </div>
      <DndContext
        sensors={sensors}
        onDragStart={(event) => {
          drag.onDragStart(event);
          const token = state.tokens.find(
            (item) => item.id === event.active.data.current?.tokenId
          );
          dragStart.current = token
            ? { id: token.id, mapId: map.id, version: token.version }
            : null;
        }}
        onDragMove={drag.onDragMove}
        onDragCancel={drag.finishDrag}
        onDragEnd={(event) => {
          const drop = drag.getDrop(event);
          drag.finishDrag();
          if (
            !drop ||
            drop.dragData.kind !== 'token-instance' ||
            move.isPending
          )
            return;
          const tokenId = drop.dragData.tokenId;
          const token = state.tokens.find((item) => item.id === tokenId);
          const started = dragStart.current;
          if (token && started?.id === token.id && started.mapId === map.id) {
            if (
              !isMapPlacementWithinBounds(
                map,
                drop.cell.x,
                drop.cell.y,
                getTokenGridSize(token.metadata)
              )
            ) {
              handleBoundsError(new Error(MAP_BOUNDS_ERROR));
              return;
            }
            move.mutate({
              sessionId,
              expectedMapId: map.id,
              id: token.id,
              expectedVersion: started.version,
              posX: drop.cell.x,
              posY: drop.cell.y,
            });
          }
        }}>
        <MapCanvas
          key={map.id}
          movementPreview={
            preview ? { ...preview, invalid: previewInvalid } : null
          }
          map={map}
          moveOnly
          fogHidden={getHiddenFogTiles(map.fogGroups)}
          canManageFog={false}
          canEditToken={() => !move.isPending}
          canRemove={false}
          canWrite
          cells={cells}
          tileTool='select'
          activeTile={null}
          canPaintTiles={false}
          dimTiles={!state.showTiles}
          onTileStroke={async () => {}}
          disableTokenDrag={move.isPending}
          dragging={!!drag.activeDragData}
          viewRequest={view}
          notesByPosition={new Map()}
          gmHelperNotes={[]}
          showGmHelperNotes={false}
          onOpenGmHelper={disableFeature}
          panMode={false}
          rightClickPans
          showGrid={grid}
          tileAssetUrls={tileAssetUrls}
          zoom={zoom}
          onZoomChange={setZoom}
          onViewportChange={onViewportChange}
          onNavigationStart={disableFeature}
          onEditToken={disableFeature}
          onRotateToken={disableFeature}
          onSelectCell={() => setSelected(null)}
          onSelectToken={setSelected}
          onRemoveToken={disableFeature}
          onViewToken={disableFeature}
          selectedCell={null}
          selectedTokenId={
            tokens.some((token) => token.id === selected) ? selected : null
          }
          tokens={tokens}
        />
      </DndContext>
      <MapBoundsDialog open={boundsErrorOpen} onClose={closeBoundsError} />
      {state.showTiles && range && (chunks.isPending || chunks.isError) && (
        <div
          role={chunks.isError ? 'alert' : 'status'}
          className='absolute bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-border bg-popover px-3 py-2 text-sm'>
          {chunks.isError
            ? t`Tiles could not be loaded. This area may contain content.`
            : t`Loading tiles…`}
          {chunks.isError && (
            <Button
              variant='outline'
              className='min-h-11'
              onClick={() => chunks.refetch()}>{t`Retry`}</Button>
          )}
        </div>
      )}
      <GmSessionPresentation
        sessionId={sessionId}
        mapId={map.id}
        canManage={false}
      />
      {state.notes.length > 0 && (
        <details className='absolute bottom-2 left-2 z-50 max-h-[40vh] max-w-sm overflow-auto rounded border bg-background p-3'>
          <summary>{t`Shared notes`}</summary>
          {state.notes.map((note) => (
            <p className='py-2 whitespace-pre-wrap' key={note.id}>
              {typeof note.content.text === 'string' ? note.content.text : ''}
            </p>
          ))}
        </details>
      )}
    </div>
  );
}
