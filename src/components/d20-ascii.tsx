import { useLingui } from '@lingui/react/macro';
import { useEffect, useState } from 'react';

type Point = readonly [number, number];
const OUTLINE: Point[] = [
  [160, 14],
  [282, 84],
  [282, 224],
  [160, 294],
  [38, 224],
  [38, 84],
];
const CROWN: Point = [160, 64];
const LEFT: Point = [76, 210];
const RIGHT: Point = [244, 210];
const EDGES: [Point, Point][] = [
  ...OUTLINE.map((point, i): [Point, Point] => [
    point,
    OUTLINE[(i + 1) % OUTLINE.length]!,
  ]),
  [CROWN, LEFT],
  [LEFT, RIGHT],
  [RIGHT, CROWN],
  [OUTLINE[0]!, CROWN],
  [OUTLINE[1]!, CROWN],
  [OUTLINE[1]!, RIGHT],
  [OUTLINE[2]!, RIGHT],
  [OUTLINE[3]!, RIGHT],
  [OUTLINE[3]!, LEFT],
  [OUTLINE[4]!, LEFT],
  [OUTLINE[5]!, LEFT],
  [OUTLINE[5]!, CROWN],
];

function edgeDistance(x: number, y: number, [a, b]: [Point, Point]) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(
    0,
    Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))
  );
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
}

export function D20Ascii() {
  const { t } = useLingui();
  const [glyphs, setGlyphs] = useState<
    { x: number; y: number; char: string; weight: number; opacity: number }[]
  >([]);

  useEffect(() => {
    let disposed = false;
    async function draw() {
      try {
        const weights = [300, 500, 800];
        const chars = ['.', ',', ':', ';', '+', '*', '#', '@'];
        await Promise.all(
          weights.map((weight) =>
            document.fonts
              .load(`${weight} 11px Figtree, Arial, sans-serif`, chars.join(''))
              .catch(() => [])
          )
        );
        if (disposed) return;
        const context = document.createElement('canvas').getContext('2d');
        if (!context) return;
        const widths = weights.map((weight) => {
          context.font = `${weight} 11px Figtree, Arial, sans-serif`;
          return chars.map((char) => context.measureText(char).width);
        });
        const next: typeof glyphs = [];
        for (let y = 14; y <= 294; y += 9) {
          const halfWidth =
            y < 84
              ? ((y - 14) * 122) / 70
              : y > 224
                ? ((294 - y) * 122) / 70
                : 122;
          for (let x = 160 - halfWidth; x < 160 + halfWidth;) {
            const distance = Math.min(
              ...EDGES.map((edge) => edgeDistance(x, y, edge))
            );
            const density =
              distance < 4 ? 1 : distance < 8 ? 0.65 : 0.15 + (x / 320) * 0.2;
            const variant = density > 0.8 ? 2 : density > 0.4 ? 1 : 0;
            const character = Math.min(
              chars.length - 1,
              Math.floor(density * chars.length)
            );
            const advance = Math.max(4, widths[variant]![character]! + 1);
            if (
              x + advance <= 160 + halfWidth &&
              !(x > 131 && x < 185 && y > 141 && y < 178)
            ) {
              next.push({
                x,
                y,
                char: chars[character]!,
                weight: weights[variant]!,
                opacity: density > 0.4 ? 1 : 0.45,
              });
            }
            x += advance;
          }
        }
        setGlyphs(next);
      } catch {
        // A plain die label remains available if font measurement is unavailable.
      }
    }
    void draw();
    return () => {
      disposed = true;
    };
  }, []);

  return (
    <svg
      viewBox='0 0 320 308'
      role='img'
      aria-label={t`Twenty-sided die drawn with typographic characters`}
      className='mx-auto w-48 text-primary sm:w-56'
      style={{
        fontFamily: 'Figtree, Arial, sans-serif',
        fontSize: 11,
        fill: 'currentColor',
      }}>
      {[300, 500, 800].map((weight) => {
        const group = glyphs.filter((glyph) => glyph.weight === weight);
        return (
          <text
            key={weight}
            x={group.map((glyph) => glyph.x).join(' ')}
            y={group.map((glyph) => glyph.y).join(' ')}
            fontWeight={weight}
            opacity={group[0]?.opacity}>
            {group.map((glyph) => glyph.char).join('')}
          </text>
        );
      })}
      <text x='160' y='174' textAnchor='middle' fontSize='38' fontWeight='800'>
        20
      </text>
    </svg>
  );
}
