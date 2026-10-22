import { CircleSlash } from 'lucide-react';

import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import { cn } from '@/utils';
import type { MapDragData } from '@/utils/map-dnd';
import {
  getPlacedTokenName,
  getPlacedTokenType,
  getTokenGridSize,
} from '@/utils/token-instance';
import { tokenTypeSelectedClasses } from '@/utils/token-sheet-styles';

export function MapDragPreview({
  cellSize,
  canceling,
  dragData,
  groupTokens,
}: {
  cellSize: number;
  canceling: boolean;
  dragData: MapDragData | null;
  groupTokens?: PlacedToken[];
}) {
  if (!dragData) return null;

  // Match the on-map marker footprint so the preview shows where the
  // token will land. The pointer sits on the top-left cell.
  const previewSize = cellSize * (dragData.gridSize - 0.2);

  return (
    <div
      style={{
        width: previewSize,
        height: previewSize,
        fontSize: previewSize * 0.375,
      }}
      className={cn(
        'relative flex items-center justify-center rounded-full border text-sm font-bold uppercase shadow-xl',
        tokenTypeSelectedClasses,
        canceling && 'border-rose-400 bg-rose-950/80 text-rose-100'
      )}
      data-token-type={dragData.tokenType}>
      {dragData.name.slice(0, 1)}
      {dragData.kind === 'token-instance' &&
        groupTokens?.map((token) => {
          if (token.id === dragData.tokenId) return null;
          const tokenSize = cellSize * (getTokenGridSize(token.metadata) - 0.2);
          return (
            <div
              key={token.id}
              className={cn(
                'pointer-events-none absolute flex items-center justify-center rounded-full border shadow-xl',
                tokenTypeSelectedClasses
              )}
              data-token-type={getPlacedTokenType(token)}
              style={{
                left: (token.posX - dragData.x) * cellSize,
                top: (token.posY - dragData.y) * cellSize,
                width: tokenSize,
                height: tokenSize,
                fontSize: tokenSize * 0.375,
              }}>
              {getPlacedTokenName(token).slice(0, 1)}
            </div>
          );
        })}
      {canceling && (
        <span className='absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-rose-500 text-rose-950'>
          <CircleSlash className='size-3' />
        </span>
      )}
    </div>
  );
}
