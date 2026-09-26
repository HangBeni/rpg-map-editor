import { useDraggable } from '@dnd-kit/core';
import { useLingui } from '@lingui/react/macro';
import { BookOpen, GripVertical, Pencil, Trash2 } from 'lucide-react';

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import { useTokenRotation } from '@/hooks/use-token-rotation';
import { cn } from '@/utils';
import {
  getTokenInstanceDragId,
  type TokenInstanceDragData,
} from '@/utils/map-dnd';
import { getPlacedTokenName, getPlacedTokenType } from '@/utils/token-instance';
import {
  tokenTypeEditorAccentClasses,
  tokenTypeSelectedClasses,
} from '@/utils/token-sheet-styles';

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
    } satisfies TokenInstanceDragData,
  });

  return {
    ...draggable,
    name,
    tokenType,
  };
}

export function MapTokenMarker({
  canEditGmTokens,
  canRemove,
  canWrite,
  disableDrag = false,
  onEdit,
  onRemove,
  onRotate,
  onRotationCancelChange,
  onSelect,
  onView,
  selected,
  token,
}: {
  canEditGmTokens: boolean;
  canRemove: boolean;
  canWrite: boolean;
  disableDrag?: boolean;
  onEdit: () => void;
  onRemove: () => void;
  onRotate: (rotation: number) => void;
  onRotationCancelChange: (cancel: (() => void) | null) => void;
  onSelect: () => void;
  onView: () => void;
  selected: boolean;
  token: PlacedToken;
}) {
  const { t } = useLingui();
  const canEdit =
    canWrite && (token.visibility !== 'gm_only' || canEditGmTokens);
  const { attributes, isDragging, listeners, name, setNodeRef, tokenType } =
    useTokenInstanceDraggable(token, undefined, !canEdit || disableDrag);
  const rotation = useTokenRotation({
    enabled: canEdit,
    onCancelChange: onRotationCancelChange,
    onRotate,
    rotation: token.rotation,
  });

  return (
    <div
      className={cn(
        'absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2',
        selected && 'z-20'
      )}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            {...attributes}
            {...listeners}
            aria-label={name}
            className={cn(
              'flex size-7 items-center justify-center rounded-full border bg-zinc-950/95 text-sm font-bold uppercase',
              !disableDrag && 'touch-none',
              canEdit && !disableDrag
                ? 'cursor-grab active:cursor-grabbing'
                : 'cursor-pointer',
              tokenTypeSelectedClasses,
              selected &&
                'ring-2 ring-white/80 ring-offset-2 ring-offset-zinc-950',
              isDragging && 'opacity-40',
              rotation.isRotating && 'cursor-crosshair'
            )}
            data-token-type={tokenType}
            onContextMenu={rotation.onContextMenu}
            onClick={(event) => {
              event.stopPropagation();
              onSelect();
            }}
            onDoubleClick={(event) => {
              event.stopPropagation();
              onView();
            }}
            onPointerCancelCapture={rotation.onPointerCancelCapture}
            onPointerDownCapture={rotation.onPointerDownCapture}
            onPointerMoveCapture={rotation.onPointerMoveCapture}
            onPointerUpCapture={rotation.onPointerUpCapture}
            ref={setNodeRef}
            style={{ transform: `rotate(${rotation.previewRotation}deg)` }}
            type='button'>
            {getTokenInitial(name)}
          </button>
        </TooltipTrigger>
        <TooltipContent sideOffset={6}>{name}</TooltipContent>
      </Tooltip>
      {selected && (
        <>
          {canEdit && (
            <button
              aria-label={t`Edit token`}
              className='absolute -top-5 -left-8 flex size-8 items-center justify-center rounded-full border border-sky-300/70 bg-sky-600 text-sky-50 shadow-md shadow-black/40 transition-colors hover:bg-sky-500 focus-visible:ring-2 focus-visible:ring-sky-200 focus-visible:outline-none'
              onClick={(event) => {
                event.stopPropagation();
                onEdit();
              }}
              onPointerDown={(event) => event.stopPropagation()}
              title={t`Edit token`}
              type='button'>
              <Pencil className='size-3.5' />
            </button>
          )}
          <button
            aria-label={t`View character sheet`}
            className='absolute -bottom-9 left-1/2 flex size-8 -translate-x-1/2 items-center justify-center rounded-full border border-amber-300/70 bg-amber-600 text-amber-50 shadow-md shadow-black/40 transition-colors hover:bg-amber-500 focus-visible:ring-2 focus-visible:ring-amber-200 focus-visible:outline-none'
            onClick={(event) => {
              event.stopPropagation();
              onView();
            }}
            onPointerDown={(event) => event.stopPropagation()}
            title={t`View character sheet`}
            type='button'>
            <BookOpen className='size-3.5' />
          </button>
          {canRemove && (
            <button
              aria-label={t`Remove token`}
              className='absolute -top-5 -right-8 flex size-8 items-center justify-center rounded-full border border-rose-300/70 bg-rose-600 text-rose-50 shadow-md shadow-black/40 transition-colors hover:bg-rose-500 focus-visible:ring-2 focus-visible:ring-rose-200 focus-visible:outline-none'
              onClick={(event) => {
                event.stopPropagation();
                onRemove();
              }}
              onPointerDown={(event) => event.stopPropagation()}
              title={t`Remove token`}
              type='button'>
              <Trash2 className='size-3.5' />
            </button>
          )}
        </>
      )}
    </div>
  );
}

export function MapTokenStackRow({
  canEditGmTokens,
  canRemove,
  canWrite,
  onRemove,
  onSelect,
  onView,
  selected,
  token,
}: {
  canEditGmTokens: boolean;
  canRemove: boolean;
  canWrite: boolean;
  onRemove: () => void;
  onSelect: () => void;
  onView: () => void;
  selected: boolean;
  token: PlacedToken;
}) {
  const { t } = useLingui();
  const canEdit =
    canWrite && (token.visibility !== 'gm_only' || canEditGmTokens);
  const { attributes, isDragging, listeners, name, setNodeRef, tokenType } =
    useTokenInstanceDraggable(token, 'stack', !canEdit);

  return (
    <div
      className={cn(
        'flex h-10 min-w-0 items-center gap-2 border-b border-zinc-800/70 px-2 last:border-b-0',
        selected && 'bg-white/10'
      )}
      data-token-type={tokenType}
      onPointerDown={(event) => event.stopPropagation()}>
      <button
        {...attributes}
        {...listeners}
        aria-label={t`Drag ${name}`}
        className={cn(
          'flex size-7 shrink-0 touch-none items-center justify-center rounded-full border bg-zinc-950/95',
          canEdit ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
          tokenTypeSelectedClasses,
          selected && 'ring-1 ring-white/70',
          isDragging && 'opacity-40'
        )}
        data-token-type={tokenType}
        onClick={(event) => {
          event.stopPropagation();
          onSelect();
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
            onClick={(event) => {
              event.stopPropagation();
              onSelect();
            }}
            onDoubleClick={(event) => {
              event.stopPropagation();
              onView();
            }}
            type='button'>
            <span className='block truncate text-[11px] leading-4 font-medium text-zinc-100'>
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
      <button
        aria-label={t`View ${name} character sheet`}
        className='flex size-7 shrink-0 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-amber-500/15 hover:text-amber-200 focus-visible:ring-2 focus-visible:ring-amber-200 focus-visible:outline-none'
        onClick={(event) => {
          event.stopPropagation();
          onView();
        }}
        title={t`View character sheet`}
        type='button'>
        <BookOpen className='size-3.5' />
      </button>
      {canRemove && (
        <button
          aria-label={t`Remove ${name}`}
          className='flex size-7 shrink-0 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-rose-500/15 hover:text-rose-200 focus-visible:ring-2 focus-visible:ring-rose-200 focus-visible:outline-none'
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
