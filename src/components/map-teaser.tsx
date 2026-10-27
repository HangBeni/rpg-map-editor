import { useLingui } from '@lingui/react/macro';
import { Shield, Skull, WandSparkles } from 'lucide-react';
import { useId } from 'react';

const COLS = 24;
const ROWS = 16;

type Tile = 'floor' | 'wall' | 'water' | 'grass' | 'tree' | 'path';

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
    [16, 12],
    [21, 13],
    [4, 12],
    [7, 13],
  ];
  for (const [x, y] of trees) set(x, y, 'tree');
  return m;
}

const MAP = buildMap();
function MapPicture() {
  const id = useId();
  return (
    <svg
      viewBox={`0 0 ${COLS} ${ROWS}`}
      className='h-full w-full'
      aria-hidden='true'
      shapeRendering='crispEdges'>
      <defs>
        <pattern
          id={`${id}-floor`}
          width='1'
          height='1'
          patternUnits='userSpaceOnUse'>
          <rect width='1' height='1' fill='var(--map-floor)' />
          <path
            d='M0 0H1V1'
            fill='none'
            stroke='var(--map-joint)'
            strokeWidth='.04'
          />
        </pattern>
        <pattern
          id={`${id}-wall`}
          width='1'
          height='1'
          patternUnits='userSpaceOnUse'>
          <rect width='1' height='1' fill='var(--map-wall)' />
          <path
            d='M0 .5H1M.5 0V.5M.2 .5V1'
            fill='none'
            stroke='var(--map-joint)'
            strokeWidth='.07'
          />
          <path d='M0 .08H1' stroke='var(--map-stone-edge)' strokeWidth='.08' />
        </pattern>
        <pattern
          id={`${id}-water`}
          width='1'
          height='1'
          patternUnits='userSpaceOnUse'>
          <rect width='1' height='1' fill='var(--map-water)' />
          <path
            d='M.1 .3H.5M.5 .7H.9'
            stroke='var(--map-ripple)'
            strokeWidth='.06'
          />
        </pattern>
        <pattern
          id={`${id}-grass`}
          width='1'
          height='1'
          patternUnits='userSpaceOnUse'>
          <rect width='1' height='1' fill='var(--map-grass)' />
          <path
            d='M.2 .3V.4M.7 .7V.85'
            stroke='var(--map-tree)'
            strokeWidth='.06'
          />
        </pattern>
        <pattern
          id={`${id}-tree`}
          width='1'
          height='1'
          patternUnits='userSpaceOnUse'>
          <rect width='1' height='1' fill='var(--map-grass)' />
          <path d='M.45 .6H.6V1H.45Z' fill='var(--map-wall)' />
          <path
            d='M.2 .15H.8V.3H.95V.7H.75V.85H.2V.65H.05V.3H.2Z'
            fill='var(--map-tree)'
          />
          <path d='M.25 .2H.65V.35H.25Z' fill='var(--map-leaf)' />
        </pattern>
        <pattern
          id={`${id}-path`}
          width='1'
          height='1'
          patternUnits='userSpaceOnUse'>
          <rect width='1' height='1' fill='var(--map-floor)' />
          <path d='M0 .2H1M0 .8H1' stroke='var(--map-wall)' strokeWidth='.08' />
        </pattern>
      </defs>
      {MAP.flatMap((row, y) =>
        row.map((tile, x) => (
          <rect
            key={`${x}-${y}`}
            x={x}
            y={y}
            width={1}
            height={1}
            fill={`url(#${id}-${tile})`}
          />
        ))
      )}
    </svg>
  );
}

const TOKEN_ICONS = [Shield, WandSparkles, Skull];
export function MapTeaser() {
  const { t } = useLingui();
  const labels = [t`Warrior token`, t`Mage token`, t`Monster token`];

  return (
    <figure className='landing-map'>
      <div role='img' aria-label={t`Map preview`} className='landing-map-scene'>
        <MapPicture />
        <div className='landing-map-fog' aria-hidden='true' />
        {TOKEN_ICONS.map((Icon, index) => (
          <div
            key={index}
            role='img'
            aria-label={labels[index]}
            className='landing-map-token'>
            <Icon aria-hidden='true' className='size-4 sm:size-5' />
          </div>
        ))}
      </div>
    </figure>
  );
}
