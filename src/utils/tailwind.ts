export const TOGGLE_EDGE_OFFSET = '0.75rem';
export const TOGGLE_PANEL_GAP = '0.75rem';

// `w-92` -> 92 (Tailwind v4 spacing units, 1 unit = 0.25rem).
export function getTailwindWidth(widthClassName: string) {
  return Number(widthClassName.slice(2));
}

export function getToggleOffset(open: boolean, widthClassName: string): string {
  if (!open) return TOGGLE_EDGE_OFFSET;
  return `calc(0.25rem * ${getTailwindWidth(widthClassName)} + ${TOGGLE_PANEL_GAP})`;
}
