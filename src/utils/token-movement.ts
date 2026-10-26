import type { DragPoint } from '@/utils/map-dnd';

export interface TokenMovementPreview {
  from: DragPoint;
  to: DragPoint;
  invalid?: boolean;
}

export function getTokenMovementFeet({ from, to }: TokenMovementPreview) {
  return Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)) * 5;
}

export function getTokenMovementFrame(
  { from, to }: TokenMovementPreview,
  elapsed: number
) {
  // Linear motion at six grid cells per second, independent of canvas zoom.
  const duration = (Math.hypot(to.x - from.x, to.y - from.y) / 6) * 1000;
  const progress = duration ? Math.min(1, Math.max(0, elapsed / duration)) : 1;
  return {
    x: from.x + (to.x - from.x) * progress,
    y: from.y + (to.y - from.y) * progress,
    complete: progress === 1,
  };
}
