import { useMemo } from 'react';

import type { GmHelperNote } from '@/db/schemas/gm-helper-note/validation';
import type { TileAppearance } from '@/db/schemas/tile-definition/validation';
import type { ParsedCell } from '@/utils/editor-types';
import { getTokensByPosition } from '@/utils/token-instance';

import type { MapCanvasProps } from './map-canvas-types';

export function useMapCanvasIndexes({
  cells,
  tokens,
  gmHelperNotes,
  showGmHelperNotes,
  notesByPosition,
  selectedCell,
  strokePreview,
}: Pick<
  MapCanvasProps,
  | 'cells'
  | 'tokens'
  | 'gmHelperNotes'
  | 'showGmHelperNotes'
  | 'notesByPosition'
  | 'selectedCell'
> & { strokePreview: Map<string, TileAppearance | null> }) {
  const cellByPosition = useMemo(() => {
    const positions = new Map<string, ParsedCell>();
    for (const cell of cells) {
      const key = `${cell.x}:${cell.y}`;
      if (!positions.has(key) || cell.layer === 'terrain')
        positions.set(key, cell);
    }
    return positions;
  }, [cells]);
  const terrainCellByPosition = useMemo(
    () =>
      new Map(
        cells
          .filter((cell) => cell.layer === 'terrain')
          .map((cell) => [`${cell.x}:${cell.y}`, cell])
      ),
    [cells]
  );
  const tokensByPosition = useMemo(() => getTokensByPosition(tokens), [tokens]);
  const gmHelperNotesByPosition = useMemo(() => {
    const groups = new Map<string, GmHelperNote[]>();
    if (!showGmHelperNotes) return groups;
    for (const note of gmHelperNotes) {
      const key = `${note.posX}:${note.posY}`;
      const group = groups.get(key);
      if (group) group.push(note);
      else groups.set(key, [note]);
    }
    return groups;
  }, [gmHelperNotes, showGmHelperNotes]);
  const occupied = useMemo(() => {
    const positions = new Set([
      ...cellByPosition.keys(),
      ...tokensByPosition.keys(),
      ...notesByPosition.keys(),
      ...gmHelperNotesByPosition.keys(),
      ...strokePreview.keys(),
    ]);
    if (selectedCell) positions.add(`${selectedCell.x}:${selectedCell.y}`);
    return positions;
  }, [
    cellByPosition,
    tokensByPosition,
    notesByPosition,
    gmHelperNotesByPosition,
    selectedCell,
    strokePreview,
  ]);

  return {
    cellByPosition,
    terrainCellByPosition,
    tokensByPosition,
    gmHelperNotesByPosition,
    occupied,
  };
}
