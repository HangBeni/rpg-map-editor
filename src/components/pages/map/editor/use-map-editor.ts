import {
  type DragEndEvent,
  type DndContextProps,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { useLingui } from '@lingui/react/macro';
import { useHotkeys } from '@tanstack/react-hotkeys';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';

import { useMapEditorNotesPanel } from '@/components/pages/map/editor/use-map-editor-notes-panel';
import { useMapEditorTileData } from '@/components/pages/map/editor/use-map-editor-tile-data';
import { useMapTileLibrary } from '@/components/pages/map/tiles/use-map-tile-library';
import { useMapTilePainting } from '@/components/pages/map/tiles/use-map-tile-painting';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { TileDefinition } from '@/db/schemas/tile-definition/validation';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import { useMapBoundsError } from '@/hooks/use-map-bounds-error';
import { useMapDragHover } from '@/hooks/use-map-drag-hover';
import { useMapEditorActions } from '@/hooks/use-map-editor-actions';
import { useMapEditorData } from '@/hooks/use-map-editor-data';
import { useMapNotes } from '@/hooks/use-map-notes';
import type { EditorTool } from '@/utils/editor-types';
import { type DragPoint } from '@/utils/map-dnd';
import { isTokenVisibleThroughFog } from '@/utils/map-fog';
import { MIN_MAP_ZOOM, MAX_MAP_ZOOM, type GridBounds } from '@/utils/map-grid';
import { nextTileRotation, type TileRotation } from '@/utils/tile-rotation';
import { canActOnToken } from '@/utils/token-instance';

import type { MapAreaBounds } from '../canvas/map-canvas-area';
import { useMapCamera } from '../canvas/use-map-camera';
import { useMapFog } from '../fog/use-map-fog';
import { useMapGmHelpers } from '../notes/use-map-gm-helpers';
import type { DraggablesSidebarTab } from './draggables-library';

export interface MapEditorProps {
  map?: MapWithChunks | undefined;
  playMode?: boolean;
  sessionId?: string;
  sessionControls?: ReactNode;
  sessionToolbar?: 'open' | 'closed';
  sessionShowTiles?: boolean;
  sessionExpiresAt?: Date;
  sessionCurrentMapId?: string | null;
  changingTileVisibility?: boolean;
  onSessionTileVisibilityChange?: (show: boolean) => void;
}

const ZOOM_STEP = 0.1;

export function useMapEditor({
  map,
  playMode = false,
  sessionShowTiles = false,
}: MapEditorProps) {
  const { t } = useLingui();
  const { auth, queryClient, trpc } = useRouteContext({
    from: '/_protected',
  });

  const { boundsErrorOpen, handleBoundsError, closeBoundsError } =
    useMapBoundsError();
  const [buildPlanOpen, setBuildPlanOpen] = useState(false);
  const canWrite = map?.accessRole === 'owner' || map?.accessRole === 'gm';
  const canPlaceToken =
    !auth?.user.isAnonymous && (canWrite || map?.accessRole === 'player');
  const canCreateNote = canWrite || map?.accessRole === 'player';
  const canEditToken = canWrite || map?.accessRole === 'player';
  const gmHelpers = useMapGmHelpers(map, canWrite, handleBoundsError);
  const { cancel: cancelGmPlacement } = gmHelpers;
  const canEditPlacedToken = useCallback(
    (token: PlacedToken) =>
      canActOnToken(map?.kind, map?.accessRole, token, auth?.user.id),
    [map?.kind, map?.accessRole, auth?.user.id]
  );

  const [search, setSearch] = useState('');
  const [showGrid, setShowGrid] = useState(true);
  const [showHelperNotes, setShowHelperNotes] = useState(true);
  const [savedMapShowTiles, setShowTiles] = useState(false);
  const showTiles = playMode ? sessionShowTiles : savedMapShowTiles;
  const loadTiles = !playMode || showTiles;
  const [zoom, setZoom] = useState(1);
  const { focusRequest, viewRequest, focusAt, fit } = useMapCamera();
  const [viewportRange, setViewportRange] = useState<GridBounds | null>(null);
  const onViewportChange = useCallback((range: GridBounds) => {
    setViewportRange((previous) =>
      previous &&
      previous.minX === range.minX &&
      previous.minY === range.minY &&
      previous.maxX === range.maxX &&
      previous.maxY === range.maxY
        ? previous
        : range
    );
  }, []);
  const chunkInput = {
    mapId: map?.id ?? '',
    ...(viewportRange ?? { minX: 0, minY: 0, maxX: 0, maxY: 0 }),
  };
  const { data, isPending, isError, isSuccess, refetch, isFetching } = useQuery(
    trpc.map.getChunks.queryOptions(chunkInput, {
      trpc: { abortOnUnmount: true },
      enabled: !!map && !!viewportRange && loadTiles,
      placeholderData: keepPreviousData,
      staleTime: playMode ? 0 : Infinity,
      gcTime: 5 * 60 * 1000,
      refetchOnWindowFocus: 'always',
      refetchOnReconnect: 'always',
    })
  );
  const [tool, setTool] = useState<EditorTool>('select');
  const [tileRotation, setTileRotation] = useState<TileRotation>(0);
  const [showNavHints, setShowNavHints] = useState(false);
  const [tokenLibraryOpen, setTokenLibraryOpen] = useState(false);
  const [libraryTab, setLibraryTab] = useState<DraggablesSidebarTab>('tokens');
  const activeLibraryTab = playMode ? 'tokens' : libraryTab;
  const changeTool = useCallback(
    (next: Parameters<typeof setTool>[0]) => {
      cancelGmPlacement();
      setTool(next);
    },
    [cancelGmPlacement]
  );
  const fog = useMapFog(map, changeTool);
  const setLibraryOpen = (open: boolean) => {
    if (!playMode && open && fog.open) {
      if (fog.pending) return;
      fog.toggle();
    }
    setTokenLibraryOpen(open);
  };
  const [activeTileId, setActiveTileId] = useState<string | null>(null);
  const tileDefinitionsQuery = useQuery(
    trpc.tileDefinition.list.queryOptions(undefined, {
      enabled: !playMode,
    })
  );
  const tileDefinitions = tileDefinitionsQuery.data ?? [];
  const activeTile =
    tileDefinitions.find((tile) => tile.id === activeTileId) ?? null;

  const disableTokenDrag = tool !== 'select' || gmHelpers.placing;
  const zoomIn = () =>
    setZoom((value) => Math.min(MAX_MAP_ZOOM, +(value + ZOOM_STEP).toFixed(2)));
  const zoomOut = () =>
    setZoom((value) => Math.max(MIN_MAP_ZOOM, +(value - ZOOM_STEP).toFixed(2)));
  const resetZoom = () => setZoom(1);

  const [pendingTokenTemplateId, setPendingTokenTemplateId] = useState<
    string | null
  >(null);
  const selectToolbarTool = (next: EditorTool) => {
    if (next === 'brush') {
      if (fog.open && fog.pending) return;
      setLibraryTab('tiles');
      setLibraryOpen(true);
    }
    if (!playMode) setPendingTokenTemplateId(null);
    changeTool(next);
  };
  const canceledDrag = useRef(false);

  const dragHover = useMapDragHover();
  const { finishDrag } = dragHover;

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 4,
      },
    })
  );

  const {
    isTokenDataError,
    isTokenDataLoading,
    tokenInstancesCollection,
    tokenLibrary,
    tokenTemplatesById,
    tokens: allTokens,
  } = useMapEditorData({
    map,
    loadTokenLibrary: tokenLibraryOpen && activeLibraryTab === 'tokens',
  });

  const tokens = useMemo(
    () =>
      allTokens.filter(
        (token) => fog.canManage || isTokenVisibleThroughFog(token, fog.hidden)
      ),
    [allTokens, fog.hidden, fog.canManage]
  );

  const { notes, notesByPosition, notesCollection } = useMapNotes({
    mapId: map?.id,
    accessRole: map?.accessRole,
  });

  const {
    applyTokenDrop,
    canRedo,
    canUndo,
    closeTokenEditor,
    closeTokenViewer,
    createNote,
    deleteNote,
    editingTokenId,
    editToken,
    placeToken,
    record,
    redo,
    removeToken,
    rotateToken,
    selectCell,
    selectedCell,
    selectedTokenId,
    selectedTokenIds,
    selectTokens,
    selectToken,
    undo,
    updateNote,
    updateToken,
    viewingTokenId,
    viewToken,
  } = useMapEditorActions({
    handleBoundsError,
    accessRole: map?.accessRole,
    mapKind: map?.kind,
    mapBounds: map,
    canCreateNote,
    canEditToken,
    canPlaceToken,
    canWrite,
    mapId: map?.id,
    notesCollection,
    tokenInstancesCollection,
    tokenTemplatesById,
    tokens,
  });

  const { cells, tileAppearance, tileAssetUrls } = useMapEditorTileData({
    activeTile,
    chunks: data?.chunks,
    chunkAssetUrls: data?.tileAssetUrls,
    loadTiles,
    map,
  });
  const {
    handleCreateTile,
    handleDeleteTile,
    handleSelectTile,
    handleUpdateTile,
    handleUploadTileAsset,
    invalidateTileLibrary,
    showTileError,
  } = useMapTileLibrary({
    canWrite,
    setActiveTileId,
    setPendingTokenTemplateId,
    setTool: changeTool,
  });
  const handleTileStroke = useMapTilePainting({
    map,
    record,
    showTileError,
    handleBoundsError,
  });
  const sidebarProps = useMapEditorNotesPanel({
    actions: { createNote, deleteNote, selectCell, selectToken, updateNote },
    canCreateNote,
    canWrite,
    cells,
    map,
    notes,
    selectedCell,
    selectedTokenIds,
    focusAt,
    tokens,
    canEditPlacedToken,
    userId: auth?.user.id,
  });
  const tileLibraryProps = {
    activeTab: activeLibraryTab,
    background: map && canWrite ? { map } : undefined,
    canPlaceToken,
    canPaint: canWrite,
    isPainting: tool === 'brush',
    activeTileId: activeTile?.id ?? null,
    onCreateTile: handleCreateTile,
    onComplexTileCreated: async (tile: TileDefinition) => {
      queryClient.setQueryData<TileDefinition[]>(
        trpc.tileDefinition.list.queryKey(),
        (current) => [
          ...(current ?? []).filter((item) => item.id !== tile.id),
          tile,
        ]
      );
      await Promise.all([
        invalidateTileLibrary(),
        queryClient.invalidateQueries({
          queryKey: trpc.asset.list.queryKey(),
        }),
      ]);
    },
    onDeleteTile: handleDeleteTile,
    onOpenChange: setLibraryOpen,
    onSelectTile: handleSelectTile,
    onSelectTokenTemplate: (templateId: string) => {
      gmHelpers.cancel();
      setPendingTokenTemplateId(templateId);
      setTool('select');
      setTokenLibraryOpen(false);
    },
    onTabChange: setLibraryTab,
    onUploadTileAsset: handleUploadTileAsset,
    onUpdateTile: handleUpdateTile,
    isError: tileDefinitionsQuery.isError,
    isLoading: tileDefinitionsQuery.isPending,
    onRetry: async () => {
      await tileDefinitionsQuery.refetch();
    },
    open: tokenLibraryOpen,
    search,
    setSearch,
    tokenLibrary,
    tiles: tileDefinitions,
  };
  const editingToken = useMemo(
    () => tokens.find((token) => token.id === editingTokenId),
    [tokens, editingTokenId]
  );
  const viewingToken = useMemo(
    () => tokens.find((token) => token.id === viewingTokenId),
    [tokens, viewingTokenId]
  );
  const [deleteTokenId, setDeleteTokenId] = useState<string | null>(null);
  const deletingToken = tokens.find((token) => token.id === deleteTokenId);
  const requestRemoveToken = (tokenId: string) => {
    const token = tokens.find((candidate) => candidate.id === tokenId);
    if (
      !token ||
      !canActOnToken(map?.kind, map?.accessRole, token, auth?.user.id, 'delete')
    )
      return;
    if (playMode) setDeleteTokenId(tokenId);
    else removeToken(tokenId);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const drop = dragHover.getDrop(event);
    dragHover.finishDrag();
    if (!canceledDrag.current) applyTokenDrop(drop);
  };

  useHotkeys([
    {
      hotkey: 'Escape',
      callback: (event) => {
        if (
          event.target instanceof HTMLElement &&
          event.target.closest('[role=dialog]')
        )
          return;
        setPendingTokenTemplateId(null);
        selectCell(null);
      },
    },
    {
      hotkey: 'Mod+Z',
      callback: (event) => {
        if (playMode) return;
        event.preventDefault();
        undo();
      },
    },
    {
      hotkey: 'Mod+Y',
      callback: (event) => {
        if (playMode) return;
        event.preventDefault();
        redo();
      },
    },
    {
      hotkey: 'Mod+Shift+Z',
      callback: (event) => {
        if (playMode) return;
        event.preventDefault();
        redo();
      },
    },
    {
      hotkey: 'Shift+R',
      callback: () => {
        if (playMode) return;
        setTileRotation((r) => nextTileRotation(r));
      },
    },
  ]);

  const handlePlaceToken = useCallback(
    (position: DragPoint) => {
      if (!pendingTokenTemplateId) return false;
      if (!placeToken(pendingTokenTemplateId, position)) return false;

      setPendingTokenTemplateId(null);
      setTokenLibraryOpen(false);
      return true;
    },
    [pendingTokenTemplateId, placeToken]
  );

  const handleNavigationStart = useCallback(() => {
    canceledDrag.current = true;
    setPendingTokenTemplateId(null);
    finishDrag();
  }, [finishDrag]);

  const { mutateAsync: setMapBounds } = useMutation(
    trpc.map.setBounds.mutationOptions()
  );
  const handleSetBounds = useCallback(
    async (bounds: MapAreaBounds) => {
      if (!map) return;
      try {
        await setMapBounds({ mapId: map.id, ...bounds });
        await queryClient.invalidateQueries({
          queryKey: trpc.map.getMapById.pathKey(),
        });
        toast.success(t`Active area updated`);
      } catch (error) {
        if (Error.isError(error))
          toast.error(t`Error during action`, {
            description: error.message,
          });
      }
    },
    [map, setMapBounds, queryClient, t, trpc.map.getMapById]
  );

  const handleDragStart: DndContextProps['onDragStart'] = (event) => {
    gmHelpers.cancel();
    canceledDrag.current = false;
    setPendingTokenTemplateId(null);
    const data = event.active.data.current;
    if (
      data?.kind === 'token-instance' &&
      !selectedTokenIds.has(data.tokenId)
    ) {
      selectToken(data.tokenId);
    }
    dragHover.onDragStart(event);
  };
  return {
    boundsErrorOpen,
    closeBoundsError,
    handleBoundsError,
    buildPlanOpen,
    setBuildPlanOpen,
    canWrite,
    canPlaceToken,
    canEditToken,
    gmHelpers,
    canEditPlacedToken,
    showGrid,
    setShowGrid,
    tileRotation,
    setTileRotation,
    showNavHints,
    setShowNavHints,
    showHelperNotes,
    setShowHelperNotes,
    setShowTiles,
    showTiles,
    loadTiles,
    zoom,
    setZoom,
    viewRequest,
    fit,
    viewportRange,
    onViewportChange,
    data,
    isPending,
    isError,
    isSuccess,
    refetch,
    isFetching,
    tool,
    setTool,
    changeTool,
    selectToolbarTool,
    fog,
    activeTile,
    disableTokenDrag,
    zoomIn,
    zoomOut,
    resetZoom,
    pendingTokenTemplateId,
    setPendingTokenTemplateId,
    handleDragStart,
    dragHover,
    finishDrag,
    sensors,
    isTokenDataError,
    isTokenDataLoading,
    tokens,
    notes,
    notesByPosition,
    focusRequest,
    focusAt,
    canRedo,
    canUndo,
    closeTokenEditor,
    closeTokenViewer,
    editToken,
    redo,
    removeToken,
    rotateToken,
    selectCell,
    selectedCell,
    selectedTokenId,
    selectedTokenIds,
    selectTokens,
    selectToken,
    undo,
    updateToken,
    viewToken,
    cells,
    tileAppearance,
    tileAssetUrls,
    handleTileStroke,
    sidebarProps,
    tileLibraryProps,
    editingToken,
    viewingToken,
    setDeleteTokenId,
    deletingToken,
    requestRemoveToken,
    handleDragEnd,
    handlePlaceToken,
    handleNavigationStart,
    handleSetBounds,
  };
}
