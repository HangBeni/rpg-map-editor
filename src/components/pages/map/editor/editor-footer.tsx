import { useLingui } from '@lingui/react/macro';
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
  Redo2,
  RotateCw,
  ScrollText,
  SlidersHorizontal,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useState } from 'react';

import { LanguageSwitcher } from '@/components/language-switcher';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import type { EditorTool } from '@/utils/editor-types';

export function EditorToolbar({
  playMode = false,
  onOpenBuildPlan,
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
  const { t } = useLingui();
  const [moreOpen, setMoreOpen] = useState(false);
  if (!mapId) return null;

  const fitButton = (
    <IconButton label={t`Fit map`} onClick={onFit}>
      <Expand />
    </IconButton>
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

  const selectAndPan = (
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
    </>
  );
  const fogButton = canManageFog && (
    <IconButton
      label={t`Fog of war`}
      active={fogOpen}
      disabled={fogDisabled}
      onClick={() => {
        setMoreOpen(false);
        onToggleFog?.();
      }}>
      <CloudFog />
    </IconButton>
  );
  const noteButton = canManageHelpers && (
    <IconButton
      active={placingHelper}
      label={t`Place GM note`}
      onClick={() => {
        setMoreOpen(false);
        onToggleHelper?.();
      }}>
      <ScrollText />
    </IconButton>
  );
  const planButton = onOpenBuildPlan && (
    <IconButton
      label={t`Bill of materials`}
      onClick={() => {
        setMoreOpen(false);
        onOpenBuildPlan();
      }}>
      <Blocks />
    </IconButton>
  );
  const hints = showNavHints && (
    <div className='pointer-events-none absolute inset-x-0 bottom-full mb-2 flex justify-center px-3'>
      <div className='pxl-panel px-3 py-1.5 text-center text-xs text-muted-foreground'>
        {t`Space+Drag: pan · Scroll: zoom · Shift+R: rotate tile · Esc: cancel`}
      </div>
    </div>
  );

  if (playMode) {
    return (
      <footer
        data-token-drag-cancel-zone='true'
        className='pointer-events-none absolute inset-x-2 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex items-end justify-center gap-2 p-1'>
        <div className='pxl-panel pointer-events-auto flex shrink-0 items-center gap-1 p-1 sm:hidden [&_button]:h-11 [&_button]:min-w-10'>
          <IconButton
            active={tool === 'pan'}
            label={tool === 'pan' ? t`Select` : t`Pan`}
            onClick={() => onToolChange?.(tool === 'pan' ? 'select' : 'pan')}>
            {tool === 'pan' ? <MousePointer2 /> : <Hand />}
          </IconButton>
          <Popover>
            <PopoverTrigger asChild>
              <Button aria-label={t`Map tools`} size='icon' variant='ghost'>
                <Menu />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              side='top'
              sideOffset={8}
              className='grid grid-cols-4 place-items-center gap-1 p-3 sm:hidden'>
              {planButton}
              {viewButtons(false)}
            </PopoverContent>
          </Popover>
          {fogButton}
          {noteButton}
          {fitButton}
        </div>
        <div className='pointer-events-auto hidden flex-wrap items-end justify-between gap-4 sm:flex [&_button]:h-7 [&_svg]:size-4'>
          <div
            className='pxl-panel flex max-w-full shrink-0 flex-wrap items-center justify-center gap-1 p-1'
            role='toolbar'
            aria-label={t`Map tools`}>
            {selectAndPan}
            {fogButton}
            {planButton}
            {noteButton}
          </div>
          <div
            className='pxl-panel flex max-w-full shrink-0 flex-wrap items-center justify-center gap-1 p-1'
            role='toolbar'
            aria-label={t`Map view`}>
            {viewButtons(true)}
          </div>
        </div>
        {hints}
      </footer>
    );
  }

  const rotateButton = onRotateTile && (
    <IconButton
      active={!!tileRotation}
      label={t`Rotate tile`}
      onClick={onRotateTile}>
      <RotateCw />
    </IconButton>
  );
  const redoButton = (
    <IconButton disabled={!canRedo} label={t`Redo`} onClick={onRedo}>
      <Redo2 />
    </IconButton>
  );
  return (
    <footer
      data-token-drag-cancel-zone='true'
      className='editor-dock relative z-40 flex shrink-0 items-center justify-evenly gap-1 border-t-2 border-(--pxl-edge) bg-sidebar px-1 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:justify-between sm:px-2 md:px-4'>
      <div
        role='group'
        aria-label={t`Map tools`}
        className='editor-tools flex items-center gap-0.5 sm:gap-1'>
        {selectAndPan}
        {canEditTiles && (
          <>
            <Separator orientation='vertical' className='mx-1 h-6! sm:mx-2' />
            <IconButton
              active={tool === 'brush'}
              label={t`Paint tiles`}
              onClick={() => onToolChange?.('brush')}>
              <Paintbrush />
            </IconButton>
            <IconButton
              active={tool === 'erase'}
              label={t`Erase tiles`}
              onClick={() => onToolChange?.('erase')}>
              <Eraser />
            </IconButton>
          </>
        )}
        <div className='hidden items-center gap-1 sm:flex'>
          {rotateButton}
          {canManageFog && (
            <Separator orientation='vertical' className='mx-2 h-6!' />
          )}
          {fogButton}
          {noteButton}
          {planButton}
        </div>
      </div>
      <div className='flex items-center gap-0.5 sm:gap-1'>
        <IconButton disabled={!canUndo} label={t`Undo`} onClick={onUndo}>
          <Undo2 />
        </IconButton>
        <div className='hidden sm:flex'>{redoButton}</div>
      </div>
      <div
        role='group'
        aria-label={t`Map view`}
        className='hidden items-center gap-1 lg:flex'>
        {viewButtons(true)}
      </div>
      <div className='flex items-center gap-1 lg:hidden'>
        <div className='hidden min-[360px]:flex'>{fitButton}</div>
        <Popover open={moreOpen} onOpenChange={setMoreOpen}>
          <PopoverTrigger asChild>
            <Button
              type='button'
              aria-label={t`Map tools`}
              size='icon'
              variant='ghost'
              className='bg-transparent text-muted-foreground aria-expanded:bg-primary aria-expanded:text-primary-foreground'>
              <SlidersHorizontal />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            side='top'
            align='end'
            sideOffset={12}
            aria-label={t`Map tools`}
            onOpenAutoFocus={(event) => {
              if (event.target instanceof HTMLElement) {
                event.preventDefault();
                event.target.focus();
              }
            }}
            className='editor-dock w-88 space-y-3 p-3 lg:hidden'>
            <div className='space-y-2 sm:hidden'>
              <h2 className='text-sm'>{t`Map tools`}</h2>
              <div className='editor-actions grid grid-cols-2 gap-1'>
                {redoButton}
                {rotateButton}
                {fogButton}
                {noteButton}
                {planButton}
              </div>
              <Separator />
            </div>
            <h2 className='text-sm'>{t`Map view`}</h2>
            <div className='grid grid-cols-4 place-items-center gap-1'>
              {viewButtons(false)}
              <div className='min-[360px]:hidden'>{fitButton}</div>
            </div>
            <div className='flex items-center justify-end gap-2 border-t pt-2 sm:hidden'>
              <LanguageSwitcher />
              <ThemeSwitcher />
            </div>
          </PopoverContent>
        </Popover>
      </div>
      {hints}
    </footer>
  );
}
