import { cn } from '@/utils';
import type { ParsedCell } from '@/utils/editor-types';

export function MapCanvas({
  cells,
  height,
  onSelectCell,
  selectedCell,
  width,
}: {
  cells: ParsedCell[];
  height: number;
  onSelectCell: (cell: ParsedCell | null) => void;
  selectedCell: ParsedCell | null;
  width: number;
}) {
  const cellByPosition = new Map(
    cells.map((cell) => [`${cell.x}:${cell.y}`, cell])
  );
  const columns = Array.from({ length: width }, (_, index) => index);
  const rows = Array.from({ length: height }, (_, index) => index);

  return (
    <div className='relative z-10 flex size-full items-center justify-center p-8'>
      <div className='relative max-h-full max-w-full overflow-auto rounded-sm shadow-[0_0_80px_rgba(34,197,94,0.12)]'>
        <div
          className='grid border border-zinc-800 bg-[#0b0f12]'
          style={{
            gridTemplateColumns: `repeat(${width}, minmax(26px, 36px))`,
          }}>
          {columns.map((column) => (
            <div
              className='flex h-6 items-center justify-center border-zinc-800 border-b text-[10px] text-zinc-600'
              key={`column-${column}`}>
              {column + 1}
            </div>
          ))}
          {rows.flatMap((row) =>
            columns.map((column) => {
              const cell = cellByPosition.get(`${column}:${row}`);
              const selected = selectedCell?.key === cell?.key;
              return (
                <button
                  aria-label={`${column}, ${row}`}
                  className={cn(
                    'relative aspect-square border-zinc-800/70 border-r border-b bg-[#0b0f12] transition-colors hover:bg-zinc-800/60',
                    selected && 'outline-2 outline-emerald-500'
                  )}
                  key={`${column}:${row}`}
                  onClick={() => onSelectCell(cell ?? null)}
                  type='button'>
                  {cell && (
                    <span
                      className='absolute inset-1 rounded-sm border border-white/10'
                      style={{ backgroundColor: cell.color }}
                      title={cell.label}
                    />
                  )}
                  {column === 0 && (
                    <span className='absolute top-1/2 -left-5 -translate-y-1/2 text-[10px] text-zinc-600'>
                      {row}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
