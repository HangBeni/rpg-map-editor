export type EditorTool = 'paint' | 'erase' | 'select' | 'pan';

export type ParsedCell = {
  key: string;
  x: number;
  y: number;
  layer: string;
  label: string;
  category: string;
  color: string;
};

export type TileOption = {
  id: string;
  label: string;
  category: string;
  color: string;
  count: number;
};

export type TileCategoryGroup = {
  category: string;
  options: TileOption[];
};
