import {
  layoutNextLine,
  type LayoutCursor,
  type PreparedTextWithSegments,
} from '@chenglou/pretext';

export type Exclusion = {
  x: number;
  y: number;
  width: number;
  height: number;
  padding?: number;
};
export const TEASER_HEIGHT = 420;
export const LINE_HEIGHT = 28;

export function clampPosition(value: number) {
  return Math.max(0, Math.min(1, value));
}

/** Subtract the occupied intervals, including overlapping objects, from a row. */
export function openSpans(
  left: number,
  right: number,
  y: number,
  boxes: Exclusion[]
) {
  let spans = [{ left, right }];
  for (const box of boxes) {
    const padding = box.padding ?? 12;
    if (y + LINE_HEIGHT <= box.y - padding || y >= box.y + box.height + padding)
      continue;
    const start = box.x - padding;
    const end = box.x + box.width + padding;
    spans = spans.flatMap((span) => {
      if (end <= span.left || start >= span.right) return [span];
      const remaining: typeof spans = [];
      if (start > span.left) remaining.push({ left: span.left, right: start });
      if (end < span.right) remaining.push({ left: end, right: span.right });
      return remaining;
    });
  }
  return spans.filter((span) => span.right - span.left >= 64);
}

export function flowText(
  prepared: PreparedTextWithSegments[],
  width: number,
  boxes: Exclusion[]
) {
  const columns = width >= 600 ? 2 : 1;
  const columnWidth = (width - (columns - 1) * 32) / columns;
  const heights = [0, 0];
  const lines: { text: string; x: number; y: number }[] = [];
  prepared.forEach((paragraph, index) => {
    const column = index % columns;
    const left = column * (columnWidth + 32);
    let y = heights[column]!;
    let cursor: LayoutCursor = { segmentIndex: 0, graphemeIndex: 0 };
    let finished = false;
    while (!finished && cursor.segmentIndex < paragraph.segments.length) {
      for (const span of openSpans(left, left + columnWidth, y, boxes)) {
        const line = layoutNextLine(paragraph, span.right - span.left, cursor);
        if (!line) {
          finished = true;
          break;
        }
        lines.push({ text: line.text, x: span.left, y });
        cursor = line.end;
      }
      y += LINE_HEIGHT;
    }
    heights[column] = y + LINE_HEIGHT;
  });
  return { lines, height: Math.max(TEASER_HEIGHT, ...heights) };
}
