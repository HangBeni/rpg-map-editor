import type { GridBounds } from '@/utils/map-grid';
import {
  getTokenMovementFeet,
  type TokenMovementPreview,
} from '@/utils/token-movement';

export function MapTokenMovementPath({
  preview,
  cellSize,
  bounds,
}: {
  preview: TokenMovementPreview;
  cellSize: number;
  bounds: GridBounds;
}) {
  const { from, to } = preview;
  return (
    <>
      <svg
        aria-hidden
        className={`pointer-events-none absolute z-30 overflow-visible ${preview.invalid ? 'text-red-400' : 'text-sky-300'}`}
        viewBox={`${bounds.minX} ${bounds.minY} ${bounds.maxX - bounds.minX} ${bounds.maxY - bounds.minY}`}
        style={{
          left: bounds.minX * cellSize,
          top: bounds.minY * cellSize,
          width: (bounds.maxX - bounds.minX) * cellSize,
          height: (bounds.maxY - bounds.minY) * cellSize,
        }}>
        <path
          d={`M${from.x + 0.5} ${from.y + 0.5}L${to.x + 0.5} ${to.y + 0.5}`}
          stroke='currentColor'
          strokeWidth={0.14}
          strokeOpacity={0.3}
        />
        <path
          d={`M${from.x + 0.5} ${from.y + 0.5}L${to.x + 0.5} ${to.y + 0.5}`}
          stroke='currentColor'
          strokeWidth={0.04}
          strokeDasharray='0.15 0.1'
        />
        <rect
          x={to.x}
          y={to.y}
          width={1}
          height={1}
          fill='currentColor'
          fillOpacity={0.2}
          stroke='currentColor'
          strokeWidth={0.03}
        />
        <circle
          cx={from.x + 0.5}
          cy={from.y + 0.5}
          r={0.1}
          fill='currentColor'
        />
      </svg>
      <span
        className={`pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full rounded border px-2 py-1 text-xs font-bold whitespace-nowrap ${preview.invalid ? 'border-red-400 bg-slate-950 text-red-100' : 'border-sky-300 bg-slate-950 text-sky-100'}`}
        style={{ left: (to.x + 0.5) * cellSize, top: to.y * cellSize - 4 }}>
        {getTokenMovementFeet(preview)} ft
      </span>
    </>
  );
}
