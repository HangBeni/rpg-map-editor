import type { GmHelperNote } from '@/db/schemas/gm-helper-note/validation';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { Note } from '@/db/schemas/note/validation';
import type {
  TileAppearance,
  TileStrokeChange,
} from '@/db/schemas/tile-definition/validation';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import type { EditorTool, ParsedCell } from '@/utils/editor-types';
import type { DragPoint } from '@/utils/map-dnd';
import { type GridBounds } from '@/utils/map-grid';
import type { TileRotation } from '@/utils/tile-rotation';
import type { TokenMovementPreview } from '@/utils/token-movement';

import { type MapAreaBounds } from './map-canvas-area';

export interface MapFocusRequest {
  nonce: number;
  x: number;
  y: number;
}

export interface MapViewRequest {
  nonce: number;
  kind: 'fit';
}

export interface MapCanvasProps {
  map: MapWithChunks;
  fogHidden: ReadonlySet<string>;
  fogHighlight?: ReadonlySet<string>;
  onFogHover?: (point: DragPoint | null) => void;
  getFogGroupAt?: (point: DragPoint) => string | undefined;
  onInspectFog?: (groupId: string) => void;
  fogDraft?: ReadonlySet<string>;
  canManageFog: boolean;
  onFogPaint?: (points: DragPoint[], erase: boolean) => void;
  canEditToken: (token: PlacedToken) => boolean;
  canRemove: boolean;
  moveOnly?: boolean;
  canWrite: boolean;
  cells: ParsedCell[];
  tileTool: EditorTool;
  tileRotation?: TileRotation;
  activeTile: TileAppearance | null;
  canPaintTiles: boolean;
  dimTiles: boolean;
  onTileStroke: (changes: TileStrokeChange[]) => Promise<void>;
  disableTokenDrag: boolean;
  placingToken?: boolean;
  dragging: boolean;
  movementPreview?: TokenMovementPreview | null;
  focusRequest?: MapFocusRequest | null;
  viewRequest?: MapViewRequest | null;
  notesByPosition: ReadonlyMap<string, Note[]>;
  gmHelperNotes: GmHelperNote[];
  showGmHelperNotes: boolean;
  onOpenGmHelper: (note: GmHelperNote) => void;
  onPlaceGmHelper?: (position: DragPoint) => void;
  panMode: boolean;
  rightClickPans: boolean;
  showGrid: boolean;
  tileAssetUrls?: Record<string, string>;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  onViewportChange: (range: GridBounds) => void;
  onNavigationStart: () => void;
  onEditToken: (tokenId: string) => void;
  onSetBounds?: (bounds: MapAreaBounds) => void;
  onPlaceToken?: (position: DragPoint) => boolean;
  onRotateToken: (tokenId: string, rotation: number) => void;
  onSelectCell: (cell: ParsedCell | null) => void;
  onSelectTokens?: (tokenIds: string[], append?: boolean) => void;
  onSelectToken: (tokenId: string, append?: boolean) => void;
  onRemoveToken: (tokenId: string) => void;
  onViewToken: (tokenId: string) => void;
  selectedCell: ParsedCell | null;
  selectedTokenId: string | null;
  selectedTokenIds?: ReadonlySet<string>;
  tokens: PlacedToken[];
  sessionToolbar?: 'open' | 'closed';
}
