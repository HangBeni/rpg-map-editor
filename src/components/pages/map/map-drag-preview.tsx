import { CircleSlash } from 'lucide-react';

import { cn } from '@/utils';
import type { MapDragData } from '@/utils/map-dnd';
import { tokenTypeSelectedClasses } from '@/utils/token-sheet-styles';

export function MapDragPreview({
  size,
  canceling,
  dragData,
}: {
  size: number;
  canceling: boolean;
  dragData: MapDragData | null;
}) {
  if (!dragData) return null;

  return (
    <div
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, size * 0.375),
      }}
      className={cn(
        'relative flex items-center justify-center rounded-full border text-sm font-bold uppercase shadow-xl',
        tokenTypeSelectedClasses,
        canceling && 'border-rose-400 bg-rose-950/80 text-rose-100'
      )}
      data-token-type={dragData.tokenType}>
      {dragData.name.slice(0, 1)}
      {canceling ? (
        <span className='absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-rose-500 text-rose-950'>
          <CircleSlash className='size-3' />
        </span>
      ) : null}
    </div>
  );
}
