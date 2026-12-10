export type BuildMode = 'select' | 'draw' | 'remove' | 'place';

export type EditorTool =
  | 'brush'
  | 'erase'
  | 'select'
  | 'pan'
  | 'fog-add'
  | 'fog-remove';

export type ParsedCell = {
  key: string;
  x: number;
  y: number;
  layer: string;
  label: string;
  category: string;
  color: string;
  assetId?: string;
  region?: { x: number; y: number; width: number; height: number };
  rotation?: 0 | 90 | 180 | 270;
  character?: string;
  value?: unknown;
};
