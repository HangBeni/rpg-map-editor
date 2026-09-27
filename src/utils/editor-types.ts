export type EditorTool = 'brush' | 'erase' | 'select' | 'pan';

export type ParsedCell = {
  key: string;
  x: number;
  y: number;
  layer: string;
  label: string;
  category: string;
  color: string;
  character?: string;
  value?: unknown;
};
