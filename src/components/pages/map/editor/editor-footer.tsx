import { t } from '@lingui/core/macro';
import {
  Blocks,
  CloudFog,
  Eraser,
  Expand,
  Eye,
  Grid3X3,
  Hand,
  Info,
  Menu,
  MousePointer2,
  NotebookTabs,
  Paintbrush,
  RotateCw,
  ScrollText,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import type { EditorTool } from '@/utils/editor-types';

import { CloneButton } from '../shared/clone-button';
import { SharePopover } from '../shared/share-popover';

export function EditorToolbar({
  playMode = false,
  onOpenBuildPlan,
  showMapShare = true,
  showClone = true,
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
  onToggleGrid,
  onToggleShowTiles,
  onToolChange,
  onUndo,
  onZoomIn,
  onZoomOut,
  showGrid,
  showTiles,
  tool,
  tileRotation,
  onRotateTile,
  showNavHints,
  onToggleNavHints,
  zoom,
}: {
  playMode?: boolean;
  onOpenBuildPlan?: () => void;
  showMapShare?: boolean;
  showClone?: boolean;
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
  onToggleGrid?: () => void;
  onToggleShowTiles?: () => void;
  onToolChange?: (tool: EditorTool) => void;
  onUndo?: () => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  showGrid?: boolean;
  showTiles?: boolean;
  tool?: EditorTool;
  tileRotation?: 0 | 90 | 180 | 270;
  onRotateTile?: () => void;
  showNavHints?: boolean;
  onToggleNavHints?: () => void;
  zoom?: number;
}) {
  if (!mapId) return null;

  const fitButton = (
    <IconButton label={t`Fit map`} onClick={onFit}>
      <Expand />
    </IconButton>
  );

  const quickTool = (
    <>
      <IconButton
        active={tool === 'pan'}
        label={tool === 'pan' ? t`Select` : t`Pan`}
        onClick={() => onToolChange?.(tool === 'pan' ? 'select' : 'pan')}>
        {tool === 'pan' ? <MousePointer2 /> : <Hand />}
      </IconButton>
      {!playMode && (
        <>
          <IconButton disabled={!canUndo} label={t`Undo`} onClick={onUndo}>
            <Undo2 />
          </IconButton>
          <IconButton disabled={!canRedo} label={t`Redo`} onClick={onRedo}>
            <Undo2 className='scale-x-[-1]' />
          </IconButton>
        </>
      )}
    </>
  );

  const quickActions = (
    <>
      {canManageFog && (
        <IconButton
          label={t`Fog of war`}
          active={fogOpen}
          disabled={fogDisabled}
          onClick={onToggleFog}>
          <CloudFog />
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
      {fitButton}
    </>
  );

  const hasMenuTools = !!onOpenBuildPlan || !playMode;

  const menuToolButtons = (
    <>
      {onOpenBuildPlan && (
        <IconButton label={t`Bill of materials`} onClick={onOpenBuildPlan}>
          <Blocks />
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
        </>
      )}
    </>
  );

  const toolButtons = (
    <>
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
          {onRotateTile && (
            <IconButton
              active={!!tileRotation}
              label={`${t`Rotate tile`} (Shift+R)`}
              onClick={onRotateTile}>
              <RotateCw />
            </IconButton>
          )}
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
    </>
  );

  const viewButtons = (includeFit: boolean) => (
    <>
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
      {includeFit && fitButton}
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
      {onToggleNavHints && (
        <IconButton
          active={showNavHints}
          label={t`Navigation hints`}
          onClick={onToggleNavHints}>
          <Info />
        </IconButton>
      )}
    </>
  );

  return (
    <footer
      data-token-drag-cancel-zone='true'
      className='pointer-events-none absolute inset-x-2 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex items-end justify-center gap-2 p-1'>
      <div className='pxl-panel pointer-events-auto flex shrink-0 items-center justify-center gap-1 rounded-xl border border-border bg-popover p-1 shadow-lg sm:hidden [&_button]:h-11 [&_button]:min-w-10'>
        <div className='grid w-full grid-cols-[1fr_auto_1fr] items-center'>
          <div className='flex items-center gap-0.5 pl-0.5'>{quickTool}</div>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                aria-label={t`Map tools`}
                className='bg-transparent text-muted-foreground hover:text-accent-foreground'
                size='icon'
                variant='ghost'>
                <Menu />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align='center'
              side='top'
              sideOffset={8}
              className='flex flex-col gap-1 p-3 sm:hidden'>
              {hasMenuTools ? (
                <>
                  <div className='grid grid-cols-3 place-items-center gap-1'>
                    {menuToolButtons}
                  </div>
                  <Separator className='bg-border' />
                </>
              ) : null}
              <div className='grid grid-cols-4 place-items-center gap-1'>
                {viewButtons(false)}
              </div>
              {(showMapShare || showClone) && (
                <>
                  <Separator className='bg-border' />
                  <div className='flex justify-center gap-1'>
                    {showClone && <CloneButton mapId={mapId} />}
                    {showMapShare && <SharePopover mapId={mapId} />}
                  </div>
                </>
              )}
            </PopoverContent>
          </Popover>
          <div className='flex items-center justify-end gap-0.5 pr-0.5'>
            {quickActions}
          </div>
        </div>
      </div>
      <div className='pointer-events-auto hidden flex-wrap items-end justify-between gap-4 sm:flex [&_button]:h-7 [&_svg]:size-4'>
        <div
          className='pxl-panel flex max-w-full shrink-0 flex-wrap items-center justify-center gap-1 rounded-xl border border-border bg-popover p-1 shadow-lg'
          role='toolbar'
          aria-label={t`Map tools`}>
          {toolButtons}
        </div>
        <div
          className='pxl-panel flex max-w-full shrink-0 flex-wrap items-center justify-center gap-1 rounded-xl border border-border bg-popover p-1 shadow-lg'
          role='toolbar'
          aria-label={t`Map view`}>
          {viewButtons(true)}
        </div>
        {(showMapShare || showClone) && (
          <div className='pxl-panel flex shrink-0 items-center gap-1 rounded-xl border border-border bg-popover p-1 shadow-lg'>
            {showClone && <CloneButton mapId={mapId} />}
            {showMapShare && <SharePopover mapId={mapId} />}
          </div>
        )}
      </div>
      {showNavHints && (
        <div className='pointer-events-none absolute inset-x-0 bottom-full mb-1 flex justify-center'>
          <div className='pxl-panel rounded-lg border border-border bg-popover px-3 py-1.5 text-xs text-muted-foreground shadow-lg'>
            {t`Space+Drag: pan · Scroll: zoom · Shift+R: rotate tile · Esc: cancel`}
          </div>
        </div>
      )}
    </footer>
  );
}
