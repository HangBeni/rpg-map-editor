import { t } from '@lingui/core/macro';
import {
  CloudFog,
  Blocks,
  Crosshair,
  Eraser,
  Expand,
  Eye,
  Grid3X3,
  Hand,
  MousePointer2,
  NotebookTabs,
  Paintbrush,
  ScrollText,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

import { IconButton } from '@/components/ui/icon-button';
import type { EditorTool } from '@/utils/editor-types';

import { SharePopover } from '../shared/share-popover';

export function EditorToolbar({
  playMode = false,
  onOpenBuildPlan,
  showMapShare = true,
  showTileToggle = true,
  tileToggleDisabled = false,
  canEditTiles,
  canManageFog,
  fogOpen,
  fogDisabled,
  onToggleFog,
  canManageHelpers,
  placingHelper,
  onToggleHelper,
  showHelperNotes,
  onToggleShowHelperNotes,
  canRedo,
  canUndo,
  mapId,
  onRedo,
  onResetZoom,
  onFit,
  onOrigin,
  onToggleGrid,
  onToggleShowTiles,
  onToolChange,
  onUndo,
  onZoomIn,
  onZoomOut,
  showGrid,
  showTiles,
  tool,
  zoom,
}: {
  playMode?: boolean;
  onOpenBuildPlan?: () => void;
  showMapShare?: boolean;
  showTileToggle?: boolean;
  tileToggleDisabled?: boolean;
  canEditTiles?: boolean;
  canManageFog?: boolean;
  fogOpen?: boolean;
  fogDisabled?: boolean;
  onToggleFog?: () => void;
  canManageHelpers?: boolean;
  placingHelper?: boolean;
  onToggleHelper?: () => void;
  showHelperNotes?: boolean;
  onToggleShowHelperNotes?: () => void;
  canRedo?: boolean;
  canUndo?: boolean;
  mapId?: string;
  onRedo?: () => void;
  onResetZoom?: () => void;
  onFit?: () => void;
  onOrigin?: () => void;
  onToggleGrid?: () => void;
  onToggleShowTiles?: () => void;
  onToolChange?: (tool: EditorTool) => void;
  onUndo?: () => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  showGrid?: boolean;
  showTiles?: boolean;
  tool?: EditorTool;
  zoom?: number;
}) {
  if (!mapId) return null;
  return (
    <footer
      data-token-drag-cancel-zone='true'
      className='pointer-events-none absolute inset-x-2 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex items-end gap-2 overflow-x-auto overscroll-x-contain p-1 sm:flex-wrap sm:justify-center sm:gap-4 sm:overflow-visible [&_button]:h-11 [&_button]:min-w-11 sm:[&_button]:h-7 [&_svg]:size-4'>
      <div
        className='pxl-panel pointer-events-auto flex shrink-0 items-center justify-center gap-1 rounded-xl border border-border bg-popover p-1 shadow-lg sm:max-w-full sm:flex-wrap'
        role='toolbar'
        aria-label={t`Map tools`}>
        <IconButton
          active={tool === 'select'}
          label={t`Select`}
          onClick={() => onToolChange?.('select')}>
          <MousePointer2 />
        </IconButton>
        <IconButton
          active={tool === 'pan'}
          label={t`Pan`}
          onClick={() => onToolChange?.('pan')}>
          <Hand />
        </IconButton>
        {canManageFog && (
          <IconButton
            label={t`Fog of war`}
            active={fogOpen}
            disabled={fogDisabled}
            onClick={onToggleFog}>
            <CloudFog />
          </IconButton>
        )}
        {onOpenBuildPlan && (
          <IconButton label={t`Bill of materials`} onClick={onOpenBuildPlan}>
            <Blocks />
          </IconButton>
        )}
        {canManageHelpers && (
          <IconButton
            active={placingHelper}
            label={t`Place GM note`}
            onClick={onToggleHelper}>
            <ScrollText />
          </IconButton>
        )}
        {!playMode && (
          <>
            <IconButton
              active={tool === 'brush'}
              disabled={!canEditTiles}
              label={t`Paint tiles`}
              onClick={() => onToolChange?.('brush')}>
              <Paintbrush />
            </IconButton>
            <IconButton
              active={tool === 'erase'}
              disabled={!canEditTiles}
              label={t`Erase tiles`}
              onClick={() => onToolChange?.('erase')}>
              <Eraser />
            </IconButton>
            <IconButton disabled={!canUndo} label={t`Undo`} onClick={onUndo}>
              <Undo2 />
            </IconButton>
            <IconButton disabled={!canRedo} label={t`Redo`} onClick={onRedo}>
              <Undo2 className='scale-x-[-1]' />
            </IconButton>
          </>
        )}
      </div>
      <div
        className='pxl-panel pointer-events-auto flex shrink-0 items-center justify-center gap-1 rounded-xl border border-border bg-popover p-1 shadow-lg sm:max-w-full sm:flex-wrap'
        role='toolbar'
        aria-label={t`Map view`}>
        <IconButton label={t`Zoom out`} onClick={onZoomOut}>
          <ZoomOut />
        </IconButton>
        <button
          type='button'
          className='rounded px-1 text-xs text-foreground tabular-nums hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring'
          aria-label={t`Reset zoom`}
          onClick={onResetZoom}>
          {Math.round((zoom ?? 1) * 100)}%
        </button>
        <IconButton label={t`Zoom in`} onClick={onZoomIn}>
          <ZoomIn />
        </IconButton>
        <IconButton label={t`Fit map`} onClick={onFit}>
          <Expand />
        </IconButton>
        <IconButton label={t`Go to origin`} onClick={onOrigin}>
          <Crosshair />
        </IconButton>
        <IconButton
          active={showGrid}
          label={t`Toggle grid`}
          onClick={onToggleGrid}>
          <Grid3X3 />
        </IconButton>
        {showTileToggle && (
          <IconButton
            disabled={tileToggleDisabled}
            active={showTiles}
            label={t`Show tiles`}
            onClick={onToggleShowTiles}>
            <Eye />
          </IconButton>
        )}
        {canManageHelpers && (
          <IconButton
            active={showHelperNotes}
            label={showHelperNotes ? t`Hide GM notes` : t`Show GM notes`}
            onClick={onToggleShowHelperNotes}>
            <NotebookTabs />
          </IconButton>
        )}
      </div>
      {showMapShare && (
        <div className='pxl-panel pointer-events-auto shrink-0 rounded-xl border border-border bg-popover p-1 shadow-lg'>
          <SharePopover mapId={mapId} />
        </div>
      )}
    </footer>
  );
}
