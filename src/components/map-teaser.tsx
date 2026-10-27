import { useLingui } from '@lingui/react/macro';
import { Shield, Skull, WandSparkles } from 'lucide-react';

const COLS = 24;
const ROWS = 12;

type Tile = 'floor' | 'wall' | 'water' | 'grass' | 'tree' | 'path';

const TILE_COLOR: Record<Tile, string> = {
  floor: '#d8c39a',
  wall: '#5f5138',
  water: '#4a7ba6',
  grass: '#7d9b5a',
  tree: '#46653a',
  path: '#e3d3a6',
};

function buildMap(): Tile[][] {
  const m: Tile[][] = Array.from({ length: ROWS }, () =>
    Array<Tile>(COLS).fill('grass')
  );
  const set = (x: number, y: number, t: Tile) => {
    m[y]![x] = t;
  };
  for (let x = 0; x < COLS; x++) {
    set(x, 0, 'wall');
    set(x, ROWS - 1, 'wall');
  }
  for (let y = 0; y < ROWS; y++) {
    set(0, y, 'wall');
    set(COLS - 1, y, 'wall');
  }
  for (let y = 0; y < ROWS; y++) {
    const cx = 11 + (y % 3 === 0 ? 1 : 0);
    set(cx, y, 'water');
    set(cx + 1, y, 'water');
  }
  for (let y = 3; y <= 8; y++) for (let x = 2; x <= 7; x++) set(x, y, 'floor');
  for (let x = 2; x <= 7; x++) {
    set(x, 2, 'wall');
    set(x, 9, 'wall');
  }
  for (let y = 2; y <= 9; y++) {
    set(1, y, 'wall');
    set(8, y, 'wall');
  }
  set(8, 5, 'path');
  set(9, 5, 'path');
  set(10, 5, 'path');
  const trees: [number, number][] = [
    [14, 2],
    [16, 3],
    [18, 2],
    [20, 4],
    [15, 6],
    [19, 7],
    [21, 6],
    [14, 9],
    [17, 10],
    [20, 9],
  ];
  for (const [x, y] of trees) set(x, y, 'tree');
  return m;
}

const MAP = buildMap();
function MapPicture() {
  return (
    <svg
      viewBox={`0 0 ${COLS} ${ROWS}`}
      className='h-full w-full'
      aria-hidden='true'
      shapeRendering='crispEdges'>
      {MAP.flatMap((row, y) =>
        row.map((tile, x) => (
          <rect
            key={`${x}-${y}`}
            x={x}
            y={y}
            width={1}
            height={1}
            fill={TILE_COLOR[tile]}
          />
        ))
      )}
    </svg>
  );
}

const TOKEN_ICONS = [Shield, WandSparkles, Skull];
const TOKEN_COLORS = [
  'var(--primary)',
  'var(--secondary)',
  'var(--foreground)',
];

export function MapTeaser({ paragraphs }: { paragraphs: string[] }) {
  const { t } = useLingui();
  const labels = [t`Warrior token`, t`Mage token`, t`Monster token`];

  return (
    <div className='flow-root'>
      <div className='mx-auto mb-6 w-full max-w-70 sm:float-right sm:mb-4 sm:ml-6'>
        <div
          role='img'
          aria-label={t`Map preview`}
          className='pxl-editorial-object aspect-2/1 w-full'>
          <MapPicture />
        </div>
        <div className='mt-4 flex justify-center gap-4'>
          {TOKEN_ICONS.map((Icon, index) => (
            <div
              key={index}
              role='img'
              aria-label={labels[index]}
              className='pxl-editorial-object flex size-12 items-center justify-center rounded-full'
              style={{ background: TOKEN_COLORS[index] }}>
              <Icon aria-hidden='true' className='size-6' />
            </div>
          ))}
        </div>
      </div>
      <div className='space-y-4 leading-7'>
        {paragraphs.map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>
    </div>
  );
}
