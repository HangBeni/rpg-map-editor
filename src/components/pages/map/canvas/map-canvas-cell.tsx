import { memo } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';

import type { GmHelperNote } from '@/db/schemas/gm-helper-note/validation';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import { cn } from '@/utils';
import type { ParsedCell } from '@/utils/editor-types';
import type { DragPoint } from '@/utils/map-dnd';
import { isTokenVisibleThroughFog } from '@/utils/map-fog';
import { getTileTextColor } from '@/utils/tile-data';
import { getTokenGridSize } from '@/utils/token-instance';

import { GmHelperNoteMarker } from '../notes/gm-helper-note-marker';
import { MapTokenMarker } from '../tokens/map-token-marker';

function getVisibleTokens(
  tokens: PlacedToken[],
  selectedTokenId: string | null
) {
  const tokensBySize = new Map<number, PlacedToken>();
  for (const token of tokens) {
    const size = getTokenGridSize(token.metadata);
    if (tokensBySize.get(size)?.id !== selectedTokenId)
      tokensBySize.set(size, token);
  }
  return [...tokensBySize.values()];
}

export const EMPTY_TOKENS: PlacedToken[] = [];
export const EMPTY_GM_HELPERS: GmHelperNote[] = [];

export const MapCanvasCell = memo(function MapCanvasCell({
  blockCellSelection,
  canEditToken,
  moveOnly = false,
  canWrite,
  cell,
  column,
  disableTokenDrag,
  dimTiles,
  hiddenFog,
  highlighted,
  noteCount,
  gmHelperNotes,
  onOpenGmHelper,
  onPlaceGmHelper,
  onPlaceToken,
  onRotateToken,
  onRotationCancelChange,
  onSelectCell,
  onSelectToken,
  onViewToken,
  row,
  selected,
  selectedTokenId,
  tileAssetUrls,
  cellSize,
  tokens,
}: {
  blockCellSelection: boolean;
  canEditToken: (token: PlacedToken) => boolean;
  moveOnly?: boolean;
  canWrite: boolean;
  cell: ParsedCell | undefined;
  column: number;
  disableTokenDrag: boolean;
  dimTiles: boolean;
  hiddenFog?: ReadonlySet<string>;
  highlighted: boolean;
  noteCount: number;
  gmHelperNotes: GmHelperNote[];
  onOpenGmHelper: (note: GmHelperNote) => void;
  onPlaceGmHelper?: (position: DragPoint) => void;
  onPlaceToken?: (position: DragPoint) => boolean;
  onRotateToken: (tokenId: string, rotation: number) => void;
  onRotationCancelChange: (cancel: (() => void) | null) => void;
  onSelectCell: (cell: ParsedCell | null) => void;
  onSelectToken: (tokenId: string) => void;
  onViewToken: (tokenId: string) => void;
  row: number;
  selected: boolean;
  selectedTokenId: string | null;
  tileAssetUrls?: Record<string, string>;
  cellSize: number;
  tokens: PlacedToken[];
}) {
  const selectCell = () => {
    if (onPlaceGmHelper) {
      onPlaceGmHelper({ x: column, y: row });
      return;
    }
    if (blockCellSelection) return;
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
  const unfoggedTokens = hiddenFog?.size
    ? tokens.filter((token) => isTokenVisibleThroughFog(token, hiddenFog))
    : tokens;
  const visibleTokens = getVisibleTokens(unfoggedTokens, selectedTokenId);
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.target !== event.currentTarget ||
      (event.key !== 'Enter' && event.key !== ' ')
    )
      return;
    event.preventDefault();
    selectCell();
  };

  return (
    <div
      aria-label={`${column}, ${row}`}
      className={cn(
        'pointer-events-auto absolute transition-colors hover:bg-zinc-800/30',
        'data-[drop-hover=true]:bg-sky-950/40 data-[drop-hover=true]:outline-1 data-[drop-hover=true]:outline-sky-400',
        selected && 'outline-2 outline-emerald-500',
        highlighted && 'bg-amber-400/15 ring-2 ring-amber-400'
      )}
      data-map-cell='true'
      data-map-x={column}
      data-map-y={row}
      onClick={selectCell}
      onKeyDown={handleKeyDown}
      style={
        {
          left: column * cellSize,
          top: row * cellSize,
          width: cellSize,
          height: cellSize,
          '--map-token-size': `${cellSize * 0.8}px`,
          '--map-token-font': `${Math.max(10, cellSize * 0.3)}px`,
        } as CSSProperties
      }
      tabIndex={selected ? 0 : -1}>
      {cell?.assetId && tileAssetUrls?.[cell.assetId] ? (
        <div className='pointer-events-none absolute inset-0 z-0 overflow-hidden'>
          <img
            alt=''
            src={tileAssetUrls[cell.assetId]}
            className='pointer-events-none absolute max-w-none object-fill'
            style={{
              opacity: dimTiles ? 0.3 : 1,
              width: `${(cell.region?.width ?? 1) * 100}%`,
              height: `${(cell.region?.height ?? 1) * 100}%`,
              left: `${-(cell.region?.x ?? 0) * 100}%`,
              top: `${-(cell.region?.y ?? 0) * 100}%`,
              objectFit: cell.region ? 'fill' : 'cover',
            }}
          />
        </div>
      ) : cell?.character ? (
        <span
          className='pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden p-1 text-center font-bold'
          style={{
            backgroundColor: cell.color,
            color: getTileTextColor(cell.color),
            fontSize: Math.max(6, cellSize * 0.55),
            opacity: dimTiles ? 0.3 : 1,
          }}>
          {cell.character}
        </span>
      ) : (
        cell?.label &&
        visibleTokens.length === 0 && (
          <span
            className='pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden p-1 text-center text-xs'
            style={{ color: cell.color, opacity: dimTiles ? 0.3 : 1 }}>
            {cell.label}
          </span>
        )
      )}
      {visibleTokens.map((visibleToken) => (
        <MapTokenMarker
          cellSize={cellSize}
          canEditToken={canEditToken}
          moveOnly={moveOnly}
          canWrite={canWrite}
          disableDrag={disableTokenDrag}
          hiddenFog={hiddenFog}
          key={visibleToken.id}
          onRotate={(rotation) => onRotateToken(visibleToken.id, rotation)}
          onRotationCancelChange={onRotationCancelChange}
          onSelect={() => onSelectToken(visibleToken.id)}
          onView={() => onViewToken(visibleToken.id)}
          selected={selectedTokenId === visibleToken.id}
          token={visibleToken}
        />
      ))}
      {noteCount > 0 && (
        <span
          className={cn(
            'pointer-events-none absolute top-1 right-1 z-30 rounded-full bg-amber-400/90 text-amber-950 shadow-sm',
            noteCount === 1
              ? 'h-2 w-2'
              : 'flex h-3.5 min-w-3.5 items-center justify-center px-1 text-[9px] font-bold'
          )}>
          {noteCount > 1 ? noteCount : null}
        </span>
      )}
      {gmHelperNotes.length > 0 && (
        <GmHelperNoteMarker
          cellSize={cellSize}
          notes={gmHelperNotes}
          onOpen={(note) => {
            if (onPlaceGmHelper) onPlaceGmHelper({ x: column, y: row });
            else onOpenGmHelper(note);
          }}
        />
      )}
      {unfoggedTokens.length > 1 && (
        <span className='pointer-events-none absolute right-0 bottom-0 z-10 rounded bg-slate-950 px-0.5 text-[9px] text-amber-200'>
          {unfoggedTokens.length}
        </span>
      )}
    </div>
  );
});
