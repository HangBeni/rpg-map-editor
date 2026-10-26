import {
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  type UniqueIdentifier,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useLingui } from '@lingui/react/macro';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';

import { cn } from '@/utils';

export function useSortableItemSensors() {
  return useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );
}

export function getSortableMoveIndexes<T extends { id: string }>(
  items: T[],
  activeId: UniqueIdentifier,
  overId: UniqueIdentifier
) {
  const from = items.findIndex((item) => item.id === activeId);
  const to = items.findIndex((item) => item.id === overId);

  if (from === -1 || to === -1 || from === to) {
    return null;
  }

  return { from, to };
}

export function createSortableDragEndHandler<T extends { id: string }>(
  items: T[],
  moveValue: (from: number, to: number) => void
) {
  return ({ active, over }: DragEndEvent) => {
    if (!over) return;
    const indexes = getSortableMoveIndexes(items, active.id, over.id);
    if (!indexes) return;

    moveValue(indexes.from, indexes.to);
  };
}

export function createOrderedListActions<T extends { id: string }>(
  items: T[],
  field: {
    moveValue: (from: number, to: number) => void;
    removeValue: (index: number) => void;
  },
  setOrder: (index: number) => void
) {
  const move = (from: number, to: number) => {
    field.moveValue(from, to);
    syncOrderedIndexes(items.length, setOrder);
  };
  return {
    move,
    remove: (index: number) =>
      removeOrderedItem(
        index,
        items.length,
        (index) => field.removeValue(index),
        setOrder
      ),
    onDragEnd: createSortableDragEndHandler(items, move),
  };
}

export function removeOrderedItem(
  index: number,
  length: number,
  removeValue: (index: number) => void,
  setOrder: (index: number) => void
) {
  removeValue(index);
  syncOrderedIndexes(length - 1, setOrder);
}

export function syncOrderedIndexes(
  length: number,
  setOrder: (index: number) => void
) {
  for (let index = 0; index < length; index += 1) {
    setOrder(index);
  }
}

export function SortableItem({
  children,
  className,
  dataTokenType,
  id,
}: {
  children: (props: {
    handleProps: ButtonHTMLAttributes<HTMLButtonElement>;
    isDragging: boolean;
  }) => ReactNode;
  className: string;
  dataTokenType?: string;
  id: string;
}) {
  const {
    attributes,
    isDragging,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id });
  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };
  const handleProps = {
    ...attributes,
    ...listeners,
  } as ButtonHTMLAttributes<HTMLButtonElement>;

  return (
    <div
      className={cn(className, isDragging && 'scale-[0.99] opacity-70')}
      data-token-type={dataTokenType}
      ref={setNodeRef}
      style={style}>
      {children({ handleProps, isDragging })}
    </div>
  );
}

export function DragHandle({
  className,
  handleProps,
  label,
}: {
  className?: string;
  handleProps: ButtonHTMLAttributes<HTMLButtonElement>;
  label: string;
}) {
  return (
    <button
      {...handleProps}
      aria-label={label}
      className={cn(
        'flex size-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-md border bg-background/60 text-muted-foreground shadow-xs transition hover:bg-accent hover:text-accent-foreground active:cursor-grabbing',
        className
      )}
      type='button'>
      <GripVertical className='size-4' />
    </button>
  );
}

export function ResponsiveReorderControls({
  canMoveDown,
  canMoveUp,
  handleProps,
  label,
  onMoveDown,
  onMoveUp,
}: {
  canMoveDown: boolean;
  canMoveUp: boolean;
  handleProps: ButtonHTMLAttributes<HTMLButtonElement>;
  label: string;
  onMoveDown: () => void;
  onMoveUp: () => void;
}) {
  const { t } = useLingui();

  return (
    <>
      <DragHandle
        className='hidden lg:flex'
        handleProps={handleProps}
        label={label}
      />
      <div className='inline-flex shrink-0 overflow-hidden rounded-md border bg-background/60 shadow-xs lg:hidden'>
        <button
          aria-label={t`Move up`}
          className='flex size-9 items-center justify-center text-muted-foreground transition hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-40'
          disabled={!canMoveUp}
          onClick={onMoveUp}
          title={t`Move up`}
          type='button'>
          <ArrowUp className='size-4' />
        </button>
        <button
          aria-label={t`Move down`}
          className='flex size-9 items-center justify-center border-l text-muted-foreground transition hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-40'
          disabled={!canMoveDown}
          onClick={onMoveDown}
          title={t`Move down`}
          type='button'>
          <ArrowDown className='size-4' />
        </button>
      </div>
    </>
  );
}
