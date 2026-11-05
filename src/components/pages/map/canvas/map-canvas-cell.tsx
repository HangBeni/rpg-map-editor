import { memo } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';

import type { GmHelperNote } from '@/db/schemas/gm-helper-note/validation';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import { cn } from '@/utils';
import type { ParsedCell } from '@/utils/editor-types';
import type { DragPoint } from '@/utils/map-dnd';
import { isTokenVisibleThroughFog } from '@/utils/map-fog';
import { getTileTextColor } from '@/utils/tile-data';
import { originalCellToRotated, rotatedFootprint } from '@/utils/tile-rotation';

import { GmHelperNoteMarker } from '../notes/gm-helper-note-marker';

export const EMPTY_TOKENS: PlacedToken[] = [];
export const EMPTY_GM_HELPERS: GmHelperNote[] = [];

/**
 * Position the texture inside a cell. Unrotated tiles use percentage offsets;
 * rotated tiles rotate the full texture around the tile center and let the
 * outer inset-0 overflow-hidden clip to the cell.
 */
function getRegionStyle(cell: ParsedCell): CSSProperties {
  const region = cell.region;
  if (!region) {
    return {
      width: '100%',
      height: '100%',
      left: 0,
      top: 0,
      objectFit: 'cover',
      transform: cell.rotation ? `rotate(${cell.rotation}deg)` : undefined,
    };
  }
  return {
    width: `${region.width * 100}%`,
    height: `${region.height * 100}%`,
    left: `${-region.x * 100}%`,
    top: `${-region.y * 100}%`,
    objectFit: 'fill',
  };
}

function getRotatedImageStyle(
  cell: ParsedCell,
  cellSize: number
): CSSProperties {
  const region = cell.region!;
  const rotation = cell.rotation!;
  const { i, j } = originalCellToRotated(
    region.width,
    region.height,
    rotation,
    region.x,
    region.y
  );
  const fp = rotatedFootprint(region.width, region.height, rotation);
  const centerX = (fp.width / 2 - i) * cellSize;
  const centerY = (fp.height / 2 - j) * cellSize;
  return {
    left: centerX - (region.width / 2) * cellSize,
    top: centerY - (region.height / 2) * cellSize,
    width: region.width * cellSize,
    height: region.height * cellSize,
    transform: `rotate(${rotation}deg)`,
    transformOrigin: 'center center',
    objectFit: 'fill',
  };
}

export const MapCanvasCell = memo(function MapCanvasCell({
  blockCellSelection,
  cell,
  column,
  dimTiles,
  hiddenFog,
  highlighted,
  noteCount,
  gmHelperNotes,
  onOpenGmHelper,
  onPlaceGmHelper,
  onPlaceToken,
  onSelectCell,
  row,
  selected,
  tileAssetUrls,
  cellSize,
  tokens,
}: {
  blockCellSelection: boolean;
  cell: ParsedCell | undefined;
  column: number;
  dimTiles: boolean;
  hiddenFog?: ReadonlySet<string>;
  highlighted: boolean;
  noteCount: number;
  gmHelperNotes: GmHelperNote[];
  onOpenGmHelper: (note: GmHelperNote) => void;
  onPlaceGmHelper?: (position: DragPoint) => void;
  onPlaceToken?: (position: DragPoint) => boolean;
  onSelectCell: (cell: ParsedCell | null) => void;
  row: number;
  selected: boolean;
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
        'pointer-events-auto absolute transition-colors hover:bg-accent/30',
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
          {cell.region && cell.rotation ? (
            <img
              alt=''
              src={tileAssetUrls[cell.assetId]}
              className='pointer-events-none absolute max-w-none'
              style={{
                opacity: dimTiles ? 0.3 : 1,
                ...getRotatedImageStyle(cell, cellSize),
              }}
            />
          ) : (
            <img
              alt=''
              src={tileAssetUrls[cell.assetId]}
              className='pointer-events-none absolute max-w-none object-fill'
              style={{
                opacity: dimTiles ? 0.3 : 1,
                ...getRegionStyle(cell),
              }}
            />
          )}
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
        unfoggedTokens.length === 0 && (
          <span
            className='pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden p-1 text-center text-xs'
            style={{ color: cell.color, opacity: dimTiles ? 0.3 : 1 }}>
            {cell.label}
          </span>
        )
      )}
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
        <span className='pointer-events-none absolute right-0 bottom-0 z-10 rounded bg-popover px-0.5 text-[9px] text-primary'>
          {unfoggedTokens.length}
        </span>
      )}
    </div>
  );
});
