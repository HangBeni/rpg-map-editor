export type EditorTool = 'brush' | 'erase' | 'select' | 'pan';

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
  character?: string;
  value?: unknown;
};
