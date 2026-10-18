import {
  prepareWithSegments,
  setLocale,
  type PreparedTextWithSegments,
} from '@chenglou/pretext';
import { useLingui } from '@lingui/react/macro';
import { Shield, Skull, WandSparkles } from 'lucide-react';
import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';

import {
  clampPosition,
  flowText,
  LINE_HEIGHT,
  TEASER_HEIGHT,
} from './map-teaser-layout';

const COLS = 24;
const ROWS = 12;
const FONT = '400 16px Figtree, Arial, sans-serif';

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
const MapPicture = memo(function MapPicture() {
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
});

const INITIAL_POSITIONS = [
  { x: 0.82, y: 0.33 },
  { x: 0.08, y: 0.12 },
  { x: 0.18, y: 0.8 },
  { x: 0.87, y: 0.89 },
];
const TOKEN_ICONS = [Shield, WandSparkles, Skull];
const TOKEN_COLORS = [
  'var(--primary)',
  'var(--secondary)',
  'var(--foreground)',
];

export function MapTeaser({ paragraphs }: { paragraphs: string[] }) {
  const { t, i18n } = useLingui();
  const hintId = useId();
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    index: number;
    pointerId: number;
    x: number;
    y: number;
    startX: number;
    startY: number;
  } | null>(null);
  const [width, setWidth] = useState(0);
  const [positions, setPositions] = useState(INITIAL_POSITIONS);
  const [prepared, setPrepared] = useState<{
    text: string;
    locale: string;
    paragraphs: PreparedTextWithSegments[];
  } | null>(null);
  const text = paragraphs.join('\n\n');
  const locale = i18n.locale;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(() => setWidth(stage.clientWidth));
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let disposed = false;
    async function prepare() {
      try {
        // Measure the same fallback font we paint if the web font is unavailable.
        await document.fonts.load(FONT, text).catch(() => []);
        if (disposed) return;
        setLocale(locale);
        setPrepared({
          text,
          locale,
          paragraphs: text
            .split('\n\n')
            .map((paragraph) => prepareWithSegments(paragraph, FONT)),
        });
      } catch {
        // Keep the readable article if canvas measurement is unavailable.
      }
    }
    void prepare();
    return () => {
      disposed = true;
    };
  }, [text, locale]);

  const boxes = useMemo(
    () =>
      positions.map((position, index) => {
        const w = index === 0 ? Math.min(280, width * 0.65) : 48;
        const h = index === 0 ? w / 2 : 48;
        return {
          x: position.x * Math.max(0, width - w),
          y: position.y * (TEASER_HEIGHT - h),
          width: w,
          height: h,
          padding: index === 0 ? 12 : 8,
        };
      }),
    [positions, width]
  );
  const article = useMemo(
    () =>
      prepared?.text === text && prepared.locale === locale && width >= 64
        ? flowText(prepared.paragraphs, width, boxes)
        : null,
    [prepared, text, locale, width, boxes]
  );
  const labels = [
    t`Map preview`,
    t`Warrior token`,
    t`Mage token`,
    t`Monster token`,
  ];

  const move = (index: number, x: number, y: number) => {
    setPositions((previous) =>
      previous.map((position, i) =>
        i === index ? { x: clampPosition(x), y: clampPosition(y) } : position
      )
    );
  };

  return (
    <div>
      <div className='mb-6 flex flex-wrap items-center justify-between gap-2'>
        <Button
          variant='ghost'
          size='sm'
          onClick={() =>
            setPositions(INITIAL_POSITIONS)
          }>{t`Reset positions`}</Button>
      </div>
      <div
        ref={stageRef}
        className='relative'
        style={{ minHeight: article?.height }}>
        {article ? (
          <>
            <div className='sr-only'>
              {paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
            <div
              aria-hidden='true'
              className='pointer-events-none'
              style={{ font: FONT, lineHeight: `${LINE_HEIGHT}px` }}>
              {article.lines.map((line, index) => (
                <span
                  key={index}
                  className='absolute whitespace-pre'
                  style={{ left: line.x, top: line.y }}>
                  {line.text}
                </span>
              ))}
            </div>
            {boxes.map((box, index) => {
              const Icon = TOKEN_ICONS[index - 1];
              return (
                <button
                  key={index}
                  type='button'
                  aria-label={labels[index]}
                  aria-describedby={hintId}
                  className='pxl-editorial-object absolute z-10 cursor-grab touch-none select-none active:cursor-grabbing'
                  style={{
                    left: box.x,
                    top: box.y,
                    width: box.width,
                    height: box.height,
                    borderRadius: index === 0 ? 0 : '50%',
                    background:
                      index === 0 ? undefined : TOKEN_COLORS[index - 1],
                  }}
                  onPointerDown={(event) => {
                    if (event.button !== 0 || drag.current) return;
                    event.currentTarget.focus({ preventScroll: true });
                    event.currentTarget.setPointerCapture(event.pointerId);
                    drag.current = {
                      index,
                      pointerId: event.pointerId,
                      x: event.clientX,
                      y: event.clientY,
                      startX: positions[index]!.x,
                      startY: positions[index]!.y,
                    };
                  }}
                  onPointerMove={(event) => {
                    const active = drag.current;
                    if (!active || active.pointerId !== event.pointerId) return;
                    move(
                      index,
                      active.startX +
                        (event.clientX - active.x) /
                          Math.max(1, width - box.width),
                      active.startY +
                        (event.clientY - active.y) /
                          (TEASER_HEIGHT - box.height)
                    );
                  }}
                  onPointerUp={(event) => {
                    if (event.currentTarget.hasPointerCapture(event.pointerId))
                      event.currentTarget.releasePointerCapture(
                        event.pointerId
                      );
                    drag.current = null;
                  }}
                  onPointerCancel={() => {
                    drag.current = null;
                  }}
                  onLostPointerCapture={() => {
                    drag.current = null;
                  }}
                  onKeyDown={(event) => {
                    const dx =
                      event.key === 'ArrowLeft'
                        ? -1
                        : event.key === 'ArrowRight'
                          ? 1
                          : 0;
                    const dy =
                      event.key === 'ArrowUp'
                        ? -1
                        : event.key === 'ArrowDown'
                          ? 1
                          : 0;
                    if (!dx && !dy) return;
                    event.preventDefault();
                    const step = event.shiftKey ? 32 : 12;
                    move(
                      index,
                      positions[index]!.x +
                        (dx * step) / Math.max(1, width - box.width),
                      positions[index]!.y +
                        (dy * step) / (TEASER_HEIGHT - box.height)
                    );
                  }}>
                  {index === 0 ? (
                    <MapPicture />
                  ) : Icon ? (
                    <Icon className='mx-auto size-6' />
                  ) : null}
                </button>
              );
            })}
          </>
        ) : (
          <div className='space-y-4 leading-7'>
            {paragraphs.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
