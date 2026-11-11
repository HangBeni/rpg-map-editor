import { useDraggable } from '@dnd-kit/core';
import { useLingui } from '@lingui/react/macro';
import { BookOpen, GripVertical, Trash2 } from 'lucide-react';

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import { useTokenMovement } from '@/hooks/use-token-movement';
import { useTokenRotation } from '@/hooks/use-token-rotation';
import { cn } from '@/utils';
import {
  getTokenInstanceDragId,
  type TokenInstanceDragData,
} from '@/utils/map-dnd';
import { MAX_TOKEN_GRID_SIZE } from '@/utils/map-grid';
import {
  getPlacedTokenName,
  getPlacedTokenType,
  getTokenGridSize,
} from '@/utils/token-instance';
import {
  tokenTypeEditorAccentClasses,
  tokenTypeSelectedClasses,
} from '@/utils/token-sheet-styles';
import { iconPresets } from '@/utils/token-template';

function getTokenInitial(name: string) {
  return name.trim().slice(0, 1) || '?';
}

export function useTokenInstanceDraggable(
  token: PlacedToken,
  dragIdSuffix?: string,
  disabled = false
) {
  const name = getPlacedTokenName(token);
  const tokenType = getPlacedTokenType(token);
  const dragId = dragIdSuffix
    ? `${getTokenInstanceDragId(token.id)}:${dragIdSuffix}`
    : getTokenInstanceDragId(token.id);
  const draggable = useDraggable({
    disabled,
    id: dragId,
    data: {
      kind: 'token-instance',
      tokenId: token.id,
      x: token.posX,
      y: token.posY,
      name,
      tokenType,
      gridSize: getTokenGridSize(token.metadata),
    } satisfies TokenInstanceDragData,
  });

  return {
    ...draggable,
    name,
    tokenType,
  };
}

export function MapTokenMarker({
  cellSize,
  canEditToken,
  moveOnly = false,
  canWrite,
  disableDrag = false,
  hiddenFog,
  onRotate,
  onRotationCancelChange,
  onSelect,
  onView,
  selected,
  token,
}: {
  cellSize: number;
  canEditToken: (token: PlacedToken) => boolean;
  moveOnly?: boolean;
  canWrite: boolean;
  disableDrag?: boolean;
  hiddenFog?: ReadonlySet<string>;
  onRotate: (rotation: number) => void;
  onRotationCancelChange: (cancel: (() => void) | null) => void;
  onSelect: (append?: boolean) => void;
  onView: () => void;
  selected: boolean;
  token: PlacedToken;
}) {
  const canEdit = canWrite && canEditToken(token);
  const { attributes, isDragging, listeners, name, setNodeRef, tokenType } =
    useTokenInstanceDraggable(token, undefined, !canEdit || disableDrag);
  const rotation = useTokenRotation({
    enabled: !moveOnly && canEdit && !disableDrag,
    onCancelChange: onRotationCancelChange,
    onRotate,
    rotation: token.rotation,
  });
  const gridSize = getTokenGridSize(token.metadata);
  const markerSize = cellSize * (gridSize - 0.2);
  const movementRef = useTokenMovement(token, cellSize, hiddenFog);
  const preset = iconPresets.find(
    (preset) => preset.id === token.metadata.iconPreset
  );

  return (
    <div
      ref={movementRef}
      className='pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-popover shadow-lg ring-1 shadow-black/40 ring-foreground/60'
      style={{
        left: (token.posX + gridSize / 2) * cellSize,
        top: (token.posY + gridSize / 2) * cellSize,
        width: markerSize,
        height: markerSize,
        zIndex: 10 + (MAX_TOKEN_GRID_SIZE - gridSize) * 2 + (selected ? 1 : 0),
      }}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            {...attributes}
            {...listeners}
            aria-label={name}
            aria-pressed={selected}
            data-map-token='true'
            className={cn(
              'flex items-center justify-center rounded-full border-2 bg-popover text-sm font-bold uppercase',
              !disableDrag && 'touch-none',
              canEdit && !disableDrag
                ? 'cursor-grab active:cursor-grabbing'
                : 'cursor-pointer',
              tokenTypeSelectedClasses,
              selected &&
                'ring-2 ring-primary ring-offset-2 ring-offset-background',
              isDragging && 'opacity-40',
              rotation.isRotating && 'cursor-crosshair'
            )}
            data-token-type={tokenType}
            data-token-rotatable={!moveOnly && canEdit && !disableDrag}
            onContextMenu={rotation.onContextMenu}
            onClick={(event) => {
              event.stopPropagation();
              onSelect(event.metaKey || event.ctrlKey);
            }}
            onDoubleClick={(event) => {
              event.stopPropagation();
              if (!moveOnly) onView();
            }}
            onPointerCancelCapture={rotation.onPointerCancelCapture}
            onPointerDownCapture={rotation.onPointerDownCapture}
            onPointerMoveCapture={rotation.onPointerMoveCapture}
            onPointerUpCapture={rotation.onPointerUpCapture}
            ref={setNodeRef}
            style={{
              width: markerSize,
              height: markerSize,
              fontSize: cellSize * gridSize * 0.5,
              transform: `rotate(${rotation.previewRotation}deg)`,
            }}
            type='button'>
            {token.template.iconAsset?.url ? (
              <img
                src={token.template.iconAsset.url}
                alt=''
                draggable={false}
                className='size-full rounded-full object-contain'
              />
            ) : (
              (preset?.value ?? getTokenInitial(name))
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent sideOffset={6}>{name}</TooltipContent>
      </Tooltip>
    </div>
  );
}

export function MapTokenStackRow({
  canEditToken,
  canRemove,
  moveOnly = false,
  canWrite,
  onRemove,
  onSelect,
  onView,
  selected,
  token,
}: {
  canEditToken: (token: PlacedToken) => boolean;
  canRemove: boolean;
  moveOnly?: boolean;
  canWrite: boolean;
  onRemove: () => void;
  onSelect: (append?: boolean) => void;
  onView: () => void;
  selected: boolean;
  token: PlacedToken;
}) {
  const { t } = useLingui();
  const canEdit = canWrite && canEditToken(token);
  const { attributes, isDragging, listeners, name, setNodeRef, tokenType } =
    useTokenInstanceDraggable(token, 'stack', !canEdit);

  return (
    <div
      className={cn(
        'flex min-h-11 min-w-0 items-center gap-2 border-b border-border px-2 last:border-b-0',
        selected && 'bg-accent'
      )}
      data-token-type={tokenType}
      onPointerDown={(event) => event.stopPropagation()}>
      <button
        {...attributes}
        {...listeners}
        aria-label={t`Drag ${name}`}
        className={cn(
          'flex size-11 shrink-0 touch-none items-center justify-center rounded-full border bg-popover',
          canEdit ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
          tokenTypeSelectedClasses,
          selected && 'ring-1 ring-primary',
          isDragging && 'opacity-40'
        )}
        data-token-type={tokenType}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(event.metaKey || event.ctrlKey);
        }}
        ref={setNodeRef}
        title={t`Drag ${name}`}
        type='button'>
        <GripVertical className='size-3.5' />
      </button>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            className='min-w-0 flex-1 text-left'
            aria-pressed={selected}
            onClick={(event) => {
              event.stopPropagation();
              onSelect(event.metaKey || event.ctrlKey);
            }}
            onDoubleClick={(event) => {
              event.stopPropagation();
              if (!moveOnly) onView();
            }}
            type='button'>
            <span className='block truncate text-[11px] leading-4 font-medium text-foreground'>
              {name}
            </span>
            <span
              className={cn(
                'mt-0.5 inline-flex max-w-full rounded-sm border px-1 text-[9px] leading-3 uppercase',
                tokenTypeEditorAccentClasses
              )}
              data-token-type={tokenType}>
              {tokenType}
            </span>
          </button>
        </TooltipTrigger>
        <TooltipContent>{name}</TooltipContent>
      </Tooltip>
      {!moveOnly && (
        <button
          aria-label={t`View ${name} character sheet`}
          className='flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
          onClick={(event) => {
            event.stopPropagation();
            if (!moveOnly) onView();
          }}
          title={t`View character sheet`}
          type='button'>
          <BookOpen className='size-3.5' />
        </button>
      )}
      {canRemove && canEdit && (
        <button
          aria-label={t`Remove ${name}`}
          className='flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
          onClick={(event) => {
            event.stopPropagation();
            onRemove();
          }}
          title={t`Remove ${name}`}
          type='button'>
          <Trash2 className='size-3.5' />
        </button>
      )}
    </div>
  );
}
