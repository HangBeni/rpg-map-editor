import { useLingui } from '@lingui/react/macro';
import { useHotkey } from '@tanstack/react-hotkeys';
import { useVirtualizer } from '@tanstack/react-virtual';
import type {
  CSSProperties,
  KeyboardEvent,
  MouseEvent,
  PointerEvent,
} from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { Note } from '@/db/schemas/note/validation';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import { cn } from '@/utils';
import type { ParsedCell } from '@/utils/editor-types';
import type { DragPoint } from '@/utils/map-dnd';
import { getTokensByPosition } from '@/utils/token-instance';

import { MapTokenMarker, MapTokenStackRow } from './map-token-marker';

export interface MapFocusRequest {
  nonce: number;
  x: number;
  y: number;
}

const MAP_CELL_SIZE = 46;
const MAP_HEADER_SIZE = 24;
const MAP_PADDING = 40;
const MAP_OVERSCAN = 4;

function getVisibleToken(
  tokens: PlacedToken[],
  selectedTokenId: string | null
) {
  const selectedToken = tokens.find((token) => token.id === selectedTokenId);
  return selectedToken ?? tokens.at(-1) ?? null;
}

function MapTokenStackPopover({
  canEditGmTokens,
  canRemove,
  canWrite,
  onRemoveToken,
  onSelectToken,
  onViewToken,
  selectedTokenId,
  tokens,
}: {
  canEditGmTokens: boolean;
  canRemove: boolean;
  canWrite: boolean;
  onRemoveToken: (tokenId: string) => void;
  onSelectToken: (tokenId: string) => void;
  onViewToken: (tokenId: string) => void;
  selectedTokenId: string | null;
  tokens: PlacedToken[];
}) {
  const { t } = useLingui();
  const stackHeight = Math.min(tokens.length * 40, 224);

  if (tokens.length <= 1) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          aria-label={t`${tokens.length} tokens on this cell`}
          className='absolute right-0 bottom-0 z-30 flex h-5 min-w-5 items-center justify-center rounded-full border border-amber-300/70 bg-zinc-950/90 px-1 text-[10px] font-bold text-amber-100 shadow-sm shadow-black/40 backdrop-blur transition-colors hover:bg-zinc-900 focus-visible:ring-2 focus-visible:ring-amber-200 focus-visible:outline-none'
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
          title={t`${tokens.length} tokens on this cell`}
          type='button'
          variant='outline'>
          +{tokens.length}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='center'
        className='w-52 p-1'
        collisionPadding={12}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
        side='right'
        sideOffset={8}>
        <div className='flex h-8 items-center justify-between border-b border-zinc-800/80 px-2 text-[10px] font-semibold text-zinc-400 uppercase'>
          <span>{t`Tokens`}</span>
          <span>{tokens.length}</span>
        </div>
        <ScrollArea className='w-full' style={{ height: stackHeight }}>
          <div className='py-1'>
            {tokens.map((token) => (
              <MapTokenStackRow
                canEditGmTokens={canEditGmTokens}
                canRemove={canRemove}
                canWrite={canWrite}
                key={token.id}
                onRemove={() => onRemoveToken(token.id)}
                onSelect={() => onSelectToken(token.id)}
                onView={() => onViewToken(token.id)}
                selected={selectedTokenId === token.id}
                token={token}
              />
            ))}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}

function MapCanvasCell({
  canEditGmTokens,
  canRemove,
  canWrite,
  cell,
  column,
  disableTokenDrag,
  hasBackground,
  highlighted,
  noteCount,
  onEditToken,
  onPlaceToken,
  onRotateToken,
  onRotationCancelChange,
  onSelectCell,
  onSelectToken,
  onRemoveToken,
  onViewToken,
  row,
  selected,
  selectedTokenId,
  showGrid,
  style,
  tokens,
}: {
  canEditGmTokens: boolean;
  canRemove: boolean;
  canWrite: boolean;
  cell: ParsedCell | undefined;
  column: number;
  disableTokenDrag: boolean;
  hasBackground: boolean;
  highlighted: boolean;
  noteCount: number;
  showGrid: boolean;
  onEditToken: (tokenId: string) => void;
  onPlaceToken?: (position: DragPoint) => boolean;
  onRotateToken: (tokenId: string, rotation: number) => void;
  onRotationCancelChange: (cancel: (() => void) | null) => void;
  onSelectCell: (cell: ParsedCell | null) => void;
  onSelectToken: (tokenId: string) => void;
  onRemoveToken: (tokenId: string) => void;
  onViewToken: (tokenId: string) => void;
  row: number;
  selected: boolean;
  selectedTokenId: string | null;
  style: CSSProperties;
  tokens: PlacedToken[];
}) {
  const selectCell = () => {
    if (onPlaceToken?.({ x: column, y: row })) return;
    onSelectCell(
      cell ?? {
        key: `${column}:${row}`,
        x: column,
        y: row,
        layer: '',
        label: '',
        category: '',
        color: '',
      }
    );
  };
  const visibleToken = getVisibleToken(tokens, selectedTokenId);
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    selectCell();
  };

  return (
    <div
      aria-label={`${column}, ${row}`}
      className={cn(
        'absolute transition-colors hover:bg-zinc-800/60',
        showGrid && 'border-r border-b border-zinc-800/70',
        hasBackground ? 'bg-transparent' : 'bg-[#0b0f12]',
        'data-[drop-hover=true]:bg-sky-950/40 data-[drop-hover=true]:outline-1 data-[drop-hover=true]:outline-sky-400',
        selected && 'outline-2 outline-emerald-500',
        highlighted && 'bg-amber-400/15 ring-2 ring-amber-400'
      )}
      data-map-cell='true'
      data-map-x={column}
      data-map-y={row}
      key={`${column}:${row}`}
      onClick={selectCell}
      onKeyDown={handleKeyDown}
      role='button'
      style={style}
      tabIndex={0}>
      {visibleToken && (
        <MapTokenMarker
          canEditGmTokens={canEditGmTokens}
          canRemove={canRemove}
          canWrite={canWrite}
          disableDrag={disableTokenDrag}
          key={visibleToken.id}
          onEdit={() => onEditToken(visibleToken.id)}
          onRemove={() => onRemoveToken(visibleToken.id)}
          onRotate={(rotation) => onRotateToken(visibleToken.id, rotation)}
          onRotationCancelChange={onRotationCancelChange}
          onSelect={() => onSelectToken(visibleToken.id)}
          onView={() => onViewToken(visibleToken.id)}
          selected={selectedTokenId === visibleToken.id}
          token={visibleToken}
        />
      )}
      {noteCount > 0 ? (
        <span
          className={cn(
            'pointer-events-none absolute top-1 right-1 z-20 rounded-full bg-amber-400/90 text-amber-950 shadow-sm',
            noteCount === 1
              ? 'h-2 w-2'
              : 'flex h-3.5 min-w-3.5 items-center justify-center px-1 text-[9px] font-bold'
          )}>
          {noteCount > 1 ? noteCount : null}
        </span>
      ) : null}
      <MapTokenStackPopover
        canEditGmTokens={canEditGmTokens}
        canRemove={canRemove}
        canWrite={canWrite}
        onRemoveToken={onRemoveToken}
        onSelectToken={onSelectToken}
        onViewToken={onViewToken}
        selectedTokenId={selectedTokenId}
        tokens={tokens}
      />
      {column === 0 && (
        <span className='absolute top-1/2 -left-5 -translate-y-1/2 text-[10px] text-zinc-600'>
          {row}
        </span>
      )}
    </div>
  );
}

export function MapCanvas({
  backgroundUrl,
  canEditGmTokens,
  canRemove,
  canWrite,
  cells,
  disableTokenDrag,
  focusRequest,
  height,
  notesByPosition,
  onEditToken,
  onPlaceToken,
  panMode,
  onRotateToken,
  onSelectCell,
  onSelectToken,
  onRemoveToken,
  onViewToken,
  selectedCell,
  selectedTokenId,
  showGrid,
  tokens,
  width,
  zoom,
}: {
  backgroundUrl?: string;
  canEditGmTokens: boolean;
  canRemove: boolean;
  canWrite: boolean;
  cells: ParsedCell[];
  disableTokenDrag: boolean;
  focusRequest?: MapFocusRequest | null;
  height: number;
  notesByPosition?: ReadonlyMap<string, Note[]>;
  onEditToken: (tokenId: string) => void;
  panMode: boolean;
  showGrid: boolean;
  zoom: number;
  onPlaceToken?: (position: DragPoint) => boolean;
  onRotateToken: (tokenId: string, rotation: number) => void;
  onSelectCell: (cell: ParsedCell | null) => void;
  onSelectToken: (tokenId: string) => void;
  onRemoveToken: (tokenId: string) => void;
  onViewToken: (tokenId: string) => void;
  selectedCell: ParsedCell | null;
  selectedTokenId: string | null;
  tokens: PlacedToken[];
  width: number;
}) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const activeRotationCancelRef = useRef<(() => void) | null>(null);
  const panStateRef = useRef<{
    pointerId: number;
    scrollLeft: number;
    scrollTop: number;
    startX: number;
    startY: number;
  } | null>(null);
  const suppressNextClickRef = useRef(false);
  const handlePanPointerDown = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (!panMode || event.button !== 0 || event.pointerType !== 'mouse')
        return;
      const el = scrollContainerRef.current;
      if (!el) return;
      panStateRef.current = {
        pointerId: event.pointerId,
        scrollLeft: el.scrollLeft,
        scrollTop: el.scrollTop,
        startX: event.clientX,
        startY: event.clientY,
      };
      el.setPointerCapture(event.pointerId);
    },
    [panMode]
  );
  const handlePanPointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const pan = panStateRef.current;
      const el = scrollContainerRef.current;
      if (!pan || !el || pan.pointerId !== event.pointerId) return;
      const dx = event.clientX - pan.startX;
      const dy = event.clientY - pan.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3)
        suppressNextClickRef.current = true;
      el.scrollLeft = pan.scrollLeft - dx;
      el.scrollTop = pan.scrollTop - dy;
    },
    []
  );
  const handlePanPointerUp = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const pan = panStateRef.current;
      if (!pan || pan.pointerId !== event.pointerId) return;
      panStateRef.current = null;
      scrollContainerRef.current?.releasePointerCapture(event.pointerId);
    },
    []
  );
  const handlePanClickCapture = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      if (!suppressNextClickRef.current) return;
      suppressNextClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
    []
  );
  const handleRotationCancelChange = useCallback(
    (cancel: (() => void) | null) => {
      activeRotationCancelRef.current = cancel;
    },
    []
  );
  useHotkey(
    'Escape',
    (event) => {
      const cancelRotation = activeRotationCancelRef.current;
      if (!cancelRotation) return;

      event.preventDefault();
      cancelRotation();
    },
    { requireReset: true }
  );
  const cellByPosition = useMemo(
    () => new Map(cells.map((cell) => [`${cell.x}:${cell.y}`, cell])),
    [cells]
  );
  const tokensByPosition = useMemo(() => getTokensByPosition(tokens), [tokens]);
  const cellSize = MAP_CELL_SIZE * zoom;
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null);
  const lastFocusNonceRef = useRef<number | null>(null);
  const highlightTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (!focusRequest) return;
    if (focusRequest.nonce === lastFocusNonceRef.current) return;
    lastFocusNonceRef.current = focusRequest.nonce;

    const el = scrollContainerRef.current;
    if (el) {
      const targetLeft =
        MAP_PADDING +
        focusRequest.x * cellSize +
        cellSize / 2 -
        el.clientWidth / 2;
      const targetTop =
        MAP_PADDING +
        MAP_HEADER_SIZE +
        focusRequest.y * cellSize +
        cellSize / 2 -
        el.clientHeight / 2;
      const reduceMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches;
      el.scrollTo({
        left: targetLeft,
        top: targetTop,
        behavior: reduceMotion ? 'auto' : 'smooth',
      });
    }

    setHighlightedKey(`${focusRequest.x}:${focusRequest.y}`);
    if (highlightTimeoutRef.current) {
      window.clearTimeout(highlightTimeoutRef.current);
    }
    highlightTimeoutRef.current = window.setTimeout(
      () => setHighlightedKey(null),
      1500
    );
  }, [cellSize, focusRequest]);

  useEffect(
    () => () => {
      if (highlightTimeoutRef.current) {
        window.clearTimeout(highlightTimeoutRef.current);
      }
    },
    []
  );
  // eslint-disable-next-line react/incompatible-library -- TanStack Virtual returns non-memoizable functions; React Compiler skips memoizing this component
  const columnVirtualizer = useVirtualizer({
    count: width,
    estimateSize: () => cellSize,
    getScrollElement: () => scrollContainerRef.current,
    horizontal: true,
    overscan: MAP_OVERSCAN,
  });
  const rowVirtualizer = useVirtualizer({
    count: height,
    estimateSize: () => cellSize,
    getScrollElement: () => scrollContainerRef.current,
    overscan: MAP_OVERSCAN,
  });
  const measureRef = useRef<() => void>(() => {});
  measureRef.current = () => {
    columnVirtualizer.measure();
    rowVirtualizer.measure();
  };
  useEffect(() => {
    measureRef.current();
  }, [zoom]);
  const virtualColumns = columnVirtualizer.getVirtualItems();
  const virtualRows = rowVirtualizer.getVirtualItems();

  return (
    <div className='relative z-10 flex size-full items-center justify-center'>
      <div
        className={cn(
          'relative max-h-full max-w-full overflow-scroll rounded-sm bg-background',
          panMode && 'cursor-grab active:cursor-grabbing'
        )}
        onClickCapture={handlePanClickCapture}
        onPointerCancel={handlePanPointerUp}
        onPointerDown={handlePanPointerDown}
        onPointerMove={handlePanPointerMove}
        onPointerUp={handlePanPointerUp}
        ref={scrollContainerRef}>
        <div
          className='relative'
          style={{
            height:
              rowVirtualizer.getTotalSize() + MAP_HEADER_SIZE + MAP_PADDING * 2,
            width: columnVirtualizer.getTotalSize() + MAP_PADDING * 2,
          }}>
          {backgroundUrl && (
            <img
              alt=''
              className='pointer-events-none absolute z-0 object-fill select-none'
              draggable={false}
              src={backgroundUrl}
              style={{
                height: height * cellSize,
                left: MAP_PADDING,
                top: MAP_PADDING + MAP_HEADER_SIZE,
                width: width * cellSize,
              }}
            />
          )}
          {virtualColumns.map((virtualColumn) => (
            <div
              className='absolute flex items-center justify-center border-b border-zinc-800 text-[10px] text-zinc-600'
              key={`column-${virtualColumn.key}`}
              style={{
                height: MAP_HEADER_SIZE,
                left: MAP_PADDING + virtualColumn.start,
                top: MAP_PADDING,
                width: virtualColumn.size,
              }}>
              {virtualColumn.index + 1}
            </div>
          ))}
          {virtualRows.flatMap((virtualRow) =>
            virtualColumns.map((virtualColumn) => {
              const row = virtualRow.index;
              const column = virtualColumn.index;
              const cell = cellByPosition.get(`${column}:${row}`);
              const selected =
                !!selectedCell &&
                selectedCell.x === column &&
                selectedCell.y === row;
              return (
                <MapCanvasCell
                  canEditGmTokens={canEditGmTokens}
                  canRemove={canRemove}
                  canWrite={canWrite}
                  cell={cell}
                  column={column}
                  disableTokenDrag={disableTokenDrag}
                  hasBackground={!!backgroundUrl}
                  highlighted={highlightedKey === `${column}:${row}`}
                  key={`${column}:${row}`}
                  noteCount={
                    notesByPosition?.get(`${column}:${row}`)?.length ?? 0
                  }
                  onEditToken={onEditToken}
                  onPlaceToken={onPlaceToken}
                  onRemoveToken={onRemoveToken}
                  onRotateToken={onRotateToken}
                  onRotationCancelChange={handleRotationCancelChange}
                  onSelectCell={onSelectCell}
                  onSelectToken={onSelectToken}
                  onViewToken={onViewToken}
                  row={row}
                  selected={selected}
                  selectedTokenId={selectedTokenId}
                  showGrid={showGrid}
                  style={{
                    height: virtualRow.size,
                    left: MAP_PADDING + virtualColumn.start,
                    top: MAP_PADDING + MAP_HEADER_SIZE + virtualRow.start,
                    width: virtualColumn.size,
                  }}
                  tokens={tokensByPosition.get(`${column}:${row}`) ?? []}
                />
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
