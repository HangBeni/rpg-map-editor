import { useLingui } from '@lingui/react/macro';
import { useHotkeys } from '@tanstack/react-hotkeys';
import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';

import { Button } from '@/components/ui/button';
import {
  MAX_BUILD_REGION_CELLS,
  type BuildPiece,
  type BuildRegion,
} from '@/db/schemas/map-build-plan/validation';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import { getBuildRectangleCells } from '@/utils/bill-of-materials';
import {
  getBuildBoundary,
  getBuildRegionColor,
} from '@/utils/bill-of-materials';
import type { BuildMode } from '@/utils/editor-types';
import { MAP_CELL_SIZE } from '@/utils/map-grid';
import { getTileCells } from '@/utils/tile-data';

import { BuildRegionToolbar } from './build-region-toolbar';

// Fields canvas editing can change; undo snapshots restore exactly these.
type RegionSnapshot = Pick<
  BuildRegion,
  'x' | 'y' | 'width' | 'length' | 'cells' | 'shape' | 'disposition'
>;
const snapshotOf = (r: BuildRegion): RegionSnapshot => ({
  x: r.x,
  y: r.y,
  width: r.width,
  length: r.length,
  cells: r.cells,
  shape: r.shape,
  disposition: r.disposition,
});

export function BuildRegionPreview({
  map,
  regions,
  regionNames,
  highlighted,
  onHover,
  scale,
  disabled,
  selected,
  mode,
  onModeChange,
  onSelect,
  onUpdate,
  onError,
  pieces = [],
  selectedPieceId = null,
  onPlacePiece,
  onResizePiece,
}: {
  map: MapWithChunks;
  regions: BuildRegion[];
  regionNames: Map<string, string>;
  highlighted: string[];
  onHover: (ids: string[]) => void;
  scale: number | null;
  disabled: boolean;
  selected: string | null;
  mode: BuildMode;
  onModeChange: (mode: BuildMode) => void;
  onSelect: (id: string | null) => void;
  onUpdate: (patch: Partial<BuildRegion>) => void;
  onError: (message: string) => void;
  pieces?: BuildPiece[];
  selectedPieceId?: string | null;
  onPlacePiece?: (pieceId: string, x: number, y: number) => void;
  onResizePiece?: (
    pieceId: string,
    x: number,
    y: number,
    width: number,
    length: number
  ) => void;
}) {
  const { t } = useLingui();
  const { trpc } = useRouteContext({ from: '/_protected' });
  const query = useQuery(
    trpc.billOfMaterials.preview.queryOptions({ mapId: map.id })
  );
  const [showTiles, setShowTiles] = useState(true),
    [zoom, setZoom] = useState(MAP_CELL_SIZE * 0.5),
    [drag, setDrag] = useState<{
      x: number;
      y: number;
      w: number;
      h: number;
    } | null>(null),
    [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const centered = useRef(false);
  const lastSelected = useRef<string | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [undoStack, setUndoStack] = useState<RegionSnapshot[]>([]),
    [redoStack, setRedoStack] = useState<RegionSnapshot[]>([]);
  const [prevSelected, setPrevSelected] = useState(selected);
  if (prevSelected !== selected) {
    setPrevSelected(selected);
    setUndoStack([]);
    setRedoStack([]);
  }
  const previewChunks = query.data?.chunks;
  const uncategorized = t`Uncategorized`;
  const cells = useMemo(
    () => getTileCells({ ...map, chunks: previewChunks ?? [] }, uncategorized),
    [map, previewChunks, uncategorized]
  );
  const regionGeometry = useMemo(
    () =>
      new Map(
        regions.map((item) => {
          const usesCells = item.shape === 'outline' || item.shape === 'area';
          let centroid: { x: number; y: number };
          if (usesCells && item.cells.length) {
            let sx = 0,
              sy = 0;
            for (const cell of item.cells) {
              const [x, y] = cell.split(':').map(Number);
              sx += x!;
              sy += y!;
            }
            centroid = {
              x: sx / item.cells.length,
              y: sy / item.cells.length,
            };
          } else
            centroid = {
              x: item.x + item.width / 2,
              y: item.y + item.length / 2,
            };
          return [
            item.id,
            {
              cells: new Set(item.cells),
              boundary: usesCells ? getBuildBoundary(item.cells) : [],
              centroid,
            },
          ];
        })
      ),
    [regions]
  );
  const minX = Math.min(map.minX, ...regions.map((r) => r.x)),
    minY = Math.min(map.minY, ...regions.map((r) => r.y));
  const width =
      Math.max(map.minX + map.width, ...regions.map((r) => r.x + r.width)) -
      minX,
    length =
      Math.max(map.minY + map.height, ...regions.map((r) => r.y + r.length)) -
      minY;
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || centered.current) return;
    viewport.scrollLeft =
      (map.minX + map.width / 2 - minX) * zoom - viewport.clientWidth / 2;
    viewport.scrollTop =
      (map.minY + map.height / 2 - minY) * zoom - viewport.clientHeight / 2;
    centered.current = true;
  }, [map.minX, map.minY, map.width, map.height, minX, minY, zoom]);
  useEffect(() => {
    if (selected === lastSelected.current) return;
    lastSelected.current = selected;
    const viewport = viewportRef.current;
    const target = regions.find((r) => r.id === selected);
    if (!viewport || !target) return;
    const left = (target.x - minX) * zoom,
      top = (target.y - minY) * zoom,
      right = left + target.width * zoom,
      bottom = top + target.length * zoom;
    if (
      left >= viewport.scrollLeft &&
      top >= viewport.scrollTop &&
      right <= viewport.scrollLeft + viewport.clientWidth &&
      bottom <= viewport.scrollTop + viewport.clientHeight
    )
      return;
    viewport.scrollTo({
      left:
        (target.x + target.width / 2 - minX) * zoom - viewport.clientWidth / 2,
      top:
        (target.y + target.length / 2 - minY) * zoom -
        viewport.clientHeight / 2,
      behavior: 'smooth',
    });
  }, [selected, regions, minX, minY, zoom]);
  const region = regions.find((r) => r.id === selected);
  const canSwitchMode = (event: Event) => {
    if (disabled) return false;
    const target = event.target as HTMLElement | null;
    if (
      target?.closest('[role="dialog"]') !==
      viewportRef.current?.closest('[role="dialog"]')
    )
      return false;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.getAttribute('role') === 'combobox' ||
        target.isContentEditable)
    )
      return false;
    return true;
  };
  useHotkeys([
    {
      hotkey: 'S',
      callback: (event) => {
        if (canSwitchMode(event)) onModeChange('select');
      },
    },
    {
      hotkey: 'D',
      callback: (event) => {
        if (region && canSwitchMode(event)) onModeChange('draw');
      },
    },
    {
      hotkey: 'E',
      callback: (event) => {
        if (region && canSwitchMode(event)) onModeChange('remove');
      },
    },
    {
      hotkey: 'Mod+Z',
      callback: (event) => undoRedo(event, false),
    },
    {
      hotkey: 'Mod+Shift+Z',
      callback: (event) => undoRedo(event, true),
    },
    {
      hotkey: 'Mod+Y',
      callback: (event) => undoRedo(event, true),
    },
  ]);
  const point = (e: PointerEvent<SVGSVGElement>) => {
    const p = e.currentTarget.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    const matrix = e.currentTarget.getScreenCTM();
    if (!matrix) return null;
    const v = p.matrixTransform(matrix.inverse());
    return { x: Math.floor(v.x), y: Math.floor(v.y) };
  };
  const apply = (
    x: number,
    y: number,
    w: number,
    h: number,
    remove: boolean
  ) => {
    if (!region || disabled) return;
    if (w * h > MAX_BUILD_REGION_CELLS) {
      onError(t`Select at most 10,000 cells.`);
      return;
    }
    if (region.shape === 'outline' || region.shape === 'area' || remove) {
      if (
        !region.cells.length &&
        region.width * region.length > MAX_BUILD_REGION_CELLS
      ) {
        onError(t`Select at most 10,000 cells.`);
        return;
      }
      const occupied = new Set(
        region.cells.length ? region.cells : getBuildRectangleCells(region)
      );
      for (let dx = 0; dx < w; dx++)
        for (let dy = 0; dy < h; dy++) {
          const key = `${x + dx}:${y + dy}`;
          if (remove) occupied.delete(key);
          else occupied.add(key);
        }
      if (occupied.size > MAX_BUILD_REGION_CELLS) {
        onError(t`Select at most 10,000 cells.`);
        return;
      }
      setUndoStack((s) => [...s, snapshotOf(region)]);
      setRedoStack([]);
      const coords = Array.from(occupied).map((c) => c.split(':').map(Number));
      const xs = coords.map((c) => c[0]!),
        ys = coords.map((c) => c[1]!);
      onUpdate({
        shape:
          remove && (region.shape === 'box' || region.shape === 'flat')
            ? 'outline'
            : region.shape,
        cells: Array.from(occupied),
        ...(occupied.size === 0 ? { disposition: 'review' as const } : {}),
        ...(coords.length
          ? {
              x: Math.min(...xs),
              y: Math.min(...ys),
              width: Math.max(...xs) - Math.min(...xs) + 1,
              length: Math.max(...ys) - Math.min(...ys) + 1,
            }
          : {}),
      });
    } else {
      setUndoStack((s) => [...s, snapshotOf(region)]);
      setRedoStack([]);
      onUpdate({ x, y, width: w, length: h, cells: [] });
    }
  };
  const undoRedo = (event: Event, redo: boolean) => {
    if (!canSwitchMode(event) || !region) return;
    const stack = redo ? redoStack : undoStack,
      other = redo ? undoStack : redoStack,
      next = stack[stack.length - 1];
    if (!next) return;
    setUndoStack(redo ? [...other, snapshotOf(region)] : stack.slice(0, -1));
    setRedoStack(redo ? stack.slice(0, -1) : [...other, snapshotOf(region)]);
    onUpdate(next);
  };
  const regionAt = (x: number, y: number) =>
    [...regions]
      .reverse()
      .find((r) =>
        ['outline', 'area'].includes(r.shape)
          ? regionGeometry.get(r.id)!.cells.has(`${x}:${y}`)
          : x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.length
      );
  const selectAt = (x: number, y: number) => {
    const hit = regionAt(x, y);
    onSelect(hit?.id === selected ? null : (hit?.id ?? null));
  };
  return (
    <div className='flex min-h-0 min-w-0 flex-col gap-2'>
      <BuildRegionToolbar
        region={region}
        regions={regions}
        regionNames={regionNames}
        mode={mode}
        onModeChange={onModeChange}
        onSelect={onSelect}
        showTiles={showTiles}
        setShowTiles={setShowTiles}
        zoom={zoom}
        setZoom={setZoom}
        undoCount={undoStack.length}
        redoCount={redoStack.length}
        disabled={disabled}
        onUndo={(event) => undoRedo(event, false)}
        onRedo={(event) => undoRedo(event, true)}
        canPlace={!!selectedPieceId}
      />
      {query.isPending && (
        <p
          role='status'
          className='text-sm text-muted-foreground'>{t`Loading tiles…`}</p>
      )}
      {query.isError && (
        <div
          role='alert'
          className='flex items-center gap-2 text-sm text-destructive'>
          {query.error.message}
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={() => query.refetch()}>{t`Retry`}</Button>
        </div>
      )}
      <div
        ref={viewportRef}
        className='min-h-0 flex-1 overflow-auto rounded-lg border bg-muted'>
        <div
          className='grid min-h-full min-w-full place-items-center'
          style={{ width: width * zoom, height: length * zoom }}>
          <svg
            viewBox={`${minX} ${minY} ${width} ${length}`}
            style={{
              width: width * zoom,
              height: length * zoom,
              touchAction: mode === 'select' ? 'auto' : 'none',
            }}
            className='block max-w-none focus-visible:outline-2 focus-visible:outline-ring'
            tabIndex={0}
            role='application'
            aria-label={t`Build region outlines`}
            onKeyDown={(e) => {
              if (disabled) return;
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                onSelect(null);
                setCursor(null);
                setDrag(null);
                start.current = null;
                return;
              }
              const moves: Record<string, [number, number]> = {
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
              };
              const move = moves[e.key];
              const activeCursor = cursor ?? {
                x: Math.floor(map.minX + map.width / 2),
                y: Math.floor(map.minY + map.height / 2),
              };
              if (move) {
                e.preventDefault();
                setCursor({
                  x: Math.max(
                    minX,
                    Math.min(minX + width - 1, activeCursor.x + move[0])
                  ),
                  y: Math.max(
                    minY,
                    Math.min(minY + length - 1, activeCursor.y + move[1])
                  ),
                });
              }
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (mode === 'select') selectAt(activeCursor.x, activeCursor.y);
                else
                  apply(
                    activeCursor.x,
                    activeCursor.y,
                    1,
                    1,
                    mode === 'remove'
                  );
              }
            }}
            onPointerDown={(e) => {
              if (disabled || e.button !== 0) return;
              e.currentTarget.focus({ preventScroll: true });
              const p = point(e);
              if (!p) return;
              setCursor(p);
              if (mode === 'place') {
                if (selectedPieceId && (onPlacePiece || onResizePiece)) {
                  start.current = p;
                  setDrag({ ...p, w: 1, h: 1 });
                  e.currentTarget.setPointerCapture(e.pointerId);
                }
                return;
              }
              if (mode === 'select') {
                selectAt(p.x, p.y);
                return;
              }
              if (!region) return;
              start.current = p;
              setDrag({ ...p, w: 1, h: 1 });
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const p = point(e);
              if (!start.current) {
                const hit = p ? regionAt(p.x, p.y) : undefined;
                const next = hit ? [hit.id] : [];
                if (
                  next[0] !== highlighted[0] ||
                  next.length !== highlighted.length
                )
                  onHover(next);
                return;
              }
              if (p)
                setDrag({
                  x: Math.min(start.current.x, p.x),
                  y: Math.min(start.current.y, p.y),
                  w: Math.abs(start.current.x - p.x) + 1,
                  h: Math.abs(start.current.y - p.y) + 1,
                });
            }}
            onPointerUp={(e) => {
              if (!start.current) return;
              const p = point(e),
                a = start.current;
              start.current = null;
              setDrag(null);
              if (!p) return;
              const x = Math.min(a.x, p.x),
                y = Math.min(a.y, p.y),
                w = Math.abs(a.x - p.x) + 1,
                h = Math.abs(a.y - p.y) + 1;
              if (mode === 'place' && selectedPieceId) {
                if (w === 1 && h === 1) onPlacePiece?.(selectedPieceId, x, y);
                else onResizePiece?.(selectedPieceId, x, y, w, h);
                return;
              }
              apply(x, y, w, h, mode === 'remove' || e.shiftKey);
            }}
            onPointerCancel={() => {
              start.current = null;
              setDrag(null);
            }}
            onPointerLeave={() => onHover([])}>
            {map.backgroundUrl && (
              <image
                href={map.backgroundUrl}
                x={map.backgroundX}
                y={map.backgroundY}
                width={map.backgroundWidth}
                height={map.backgroundHeight}
              />
            )}
            {showTiles &&
              cells.map((c) => (
                <svg
                  key={c.key}
                  x={c.x}
                  y={c.y}
                  width={1}
                  height={1}
                  viewBox='0 0 1 1'
                  overflow='hidden'>
                  {c.assetId && query.data?.tileAssetUrls[c.assetId] ? (
                    <image
                      href={query.data.tileAssetUrls[c.assetId]}
                      x={-(c.region?.x ?? 0)}
                      y={-(c.region?.y ?? 0)}
                      width={c.region?.width ?? 1}
                      height={c.region?.height ?? 1}
                      preserveAspectRatio='none'
                      transform={
                        c.rotation
                          ? `rotate(${c.rotation}, 0.5, 0.5)`
                          : undefined
                      }
                    />
                  ) : (
                    <>
                      <rect width={1} height={1} fill={c.color} />
                      {c.character && (
                        <text
                          x='.5'
                          y='.7'
                          textAnchor='middle'
                          fontSize='.65'
                          fill='var(--foreground)'>
                          {c.character}
                        </text>
                      )}
                    </>
                  )}
                </svg>
              ))}
            {regions.map((r) => (
              <g
                key={r.id}
                stroke={getBuildRegionColor(r.id)}
                strokeWidth={
                  r.id === selected
                    ? 0.2
                    : highlighted.includes(r.id)
                      ? 0.1
                      : 0.06
                }
                fill={getBuildRegionColor(r.id)}
                fillOpacity={
                  r.id === selected
                    ? 0.35
                    : highlighted.includes(r.id)
                      ? 0.14
                      : 0.05
                }
                opacity={r.disposition === 'excluded' ? 0.4 : 1}
                strokeDasharray={
                  r.disposition !== 'included' ? '.2 .12' : undefined
                }>
                <title>{regionNames.get(r.id)}</title>
                {['outline', 'area'].includes(r.shape) ? (
                  <>
                    {r.shape === 'outline' &&
                      r.cells.map((c) => {
                        const [x, y] = c.split(':').map(Number);
                        return (
                          <rect
                            key={c}
                            x={x}
                            y={y}
                            width={1}
                            height={1}
                            stroke='none'
                          />
                        );
                      })}
                    {regionGeometry.get(r.id)!.boundary.map((edge, i) => (
                      <line
                        key={i}
                        x1={edge.x}
                        y1={edge.y}
                        x2={edge.x + (edge.horizontal ? 1 : 0)}
                        y2={edge.y + (edge.horizontal ? 0 : 1)}
                      />
                    ))}
                  </>
                ) : (
                  <rect x={r.x} y={r.y} width={r.width} height={r.length} />
                )}
                <text
                  x={regionGeometry.get(r.id)!.centroid.x}
                  y={regionGeometry.get(r.id)!.centroid.y}
                  textAnchor='middle'
                  dominantBaseline='central'
                  fontSize={Math.max(0.3, 11 / zoom)}
                  fontWeight={r.id === selected ? 700 : 500}
                  fill='var(--foreground)'
                  fillOpacity={1}
                  stroke='var(--background)'
                  strokeWidth={3 / zoom}
                  strokeDasharray='none'
                  paintOrder='stroke'
                  pointerEvents='none'>
                  {regionNames.get(r.id)}
                </text>
              </g>
            ))}
            {pieces.map((piece) => (
              <rect
                key={piece.id}
                x={piece.x}
                y={piece.y}
                width={piece.width}
                height={piece.length}
                fill={piece.id === selectedPieceId ? '#7c3aed' : '#a78bfa'}
                fillOpacity={piece.id === selectedPieceId ? 0.5 : 0.3}
                stroke={piece.id === selectedPieceId ? '#7c3aed' : 'none'}
                strokeWidth={piece.id === selectedPieceId ? 0.1 : 0}
                pointerEvents='none'>
                <title>{piece.name}</title>
              </rect>
            ))}
            {drag && (
              <rect
                x={drag.x}
                y={drag.y}
                width={drag.w}
                height={drag.h}
                fill='var(--primary)'
                fillOpacity='.15'
                stroke='var(--primary)'
                strokeWidth='.1'
              />
            )}
            {cursor && (
              <rect
                x={cursor.x}
                y={cursor.y}
                width={1}
                height={1}
                fill='none'
                stroke='var(--ring)'
                strokeWidth='.08'
                pointerEvents='none'
              />
            )}
          </svg>
        </div>
      </div>
      {scale !== null && (
        <p className='shrink-0 text-xs text-muted-foreground tabular-nums'>{t`1 cell = ${scale} mm`}</p>
      )}
      <p className='hidden shrink-0 text-xs leading-5 text-muted-foreground min-[900px]:block'>
        {mode === 'select'
          ? t`Select: click or arrows + Enter. Deselect: Escape.`
          : !region
            ? t`Select a region to edit.`
            : mode === 'draw'
              ? t`${region.name}: drag to draw; Shift to erase. Undo/redo: Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z.`
              : t`${region.name}: drag to erase.`}
      </p>
    </div>
  );
}
