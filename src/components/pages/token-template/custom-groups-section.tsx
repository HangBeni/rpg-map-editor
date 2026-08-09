import { closestCenter, DndContext } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Trans, useLingui } from '@lingui/react/macro';
import { Boxes, ListPlus } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';

import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import type {
  TokenTemplateCustomGroup,
  TokenTemplateCustomGroupItem,
  TokenTemplateForm,
  TokenTemplateType,
} from '@/db/schemas/token-template/validation';
import { tokenTemplateFormSchema } from '@/db/schemas/token-template/validation';
import { cn } from '@/utils';
import { withForm } from '@/utils/form';
import {
  tokenTypeEditorAccentClasses,
  tokenTypeEditorRailClasses,
  tokenTypeEditorSurfaceClasses,
} from '@/utils/token-sheet-styles';
import {
  createCustomGroup,
  createCustomGroupItem,
} from '@/utils/token-template';

import {
  createSortableDragEndHandler,
  ResponsiveReorderControls,
  removeOrderedItem,
  SortableItem,
  syncOrderedIndexes,
  useSortableItemSensors,
} from '../sortable-list';
import { EmptyState, IconButton, SectionHeader } from './sheet-controls';

interface TokenTemplateSectionProps {
  tokenType: TokenTemplateType;
}

export const CustomGroupsSection = withForm({
  defaultValues: {} as TokenTemplateForm,
  props: {} as TokenTemplateSectionProps,
  validators: {
    onDynamic: tokenTemplateFormSchema,
  },
  render: function CustomGroupsSection({ form, tokenType }) {
    const sensors = useSortableItemSensors();

    return (
      <form.AppField name='metadata.customGroups' mode='array'>
        {(groupsField) => {
          const groups = groupsField.state.value;
          const setOrder = (index: number) =>
            form.setFieldValue(`metadata.customGroups[${index}].order`, index);
          const moveGroup = (from: number, to: number) => {
            groupsField.moveValue(from, to);
            syncOrderedIndexes(groups.length, setOrder);
          };
          const handleDragEnd = createSortableDragEndHandler(groups, moveGroup);
          const removeGroup = (index: number) =>
            removeOrderedItem(
              index,
              groups.length,
              (groupIndex) => groupsField.removeValue(groupIndex),
              setOrder
            );

          return (
            <div>
              <SectionHeader
                actionLabel={<Trans>Add Group</Trans>}
                description={
                  <Trans>Create orderable key-value metadata groups.</Trans>
                }
                icon={Boxes}
                onAdd={() =>
                  groupsField.pushValue(createCustomGroup(groups.length))
                }
                tokenType={tokenType}
                title={<Trans>Custom Groups</Trans>}
              />
              {groups.length === 0 ? (
                <EmptyState icon={Boxes} tokenType={tokenType}>
                  <Trans>No custom groups yet. Add one to get started.</Trans>
                </EmptyState>
              ) : (
                <DndContext
                  collisionDetection={closestCenter}
                  id='token-template-custom-groups-dnd'
                  onDragEnd={handleDragEnd}
                  sensors={sensors}>
                  <SortableContext
                    items={groups.map((group) => group.id)}
                    strategy={verticalListSortingStrategy}>
                    <ScrollArea>
                      <div className='grid max-h-[50dvh] gap-4 pt-4'>
                        {groups.map((group, groupIndex) => (
                          <CustomGroup
                            form={form}
                            group={group}
                            groupIndex={groupIndex}
                            key={group.id}
                            onMoveDown={() =>
                              moveGroup(groupIndex, groupIndex + 1)
                            }
                            onMoveUp={() =>
                              moveGroup(groupIndex, groupIndex - 1)
                            }
                            onRemove={() => removeGroup(groupIndex)}
                            totalGroups={groups.length}
                            tokenType={tokenType}
                          />
                        ))}
                      </div>
                    </ScrollArea>
                  </SortableContext>
                </DndContext>
              )}
            </div>
          );
        }}
      </form.AppField>
    );
  },
});

function CustomGroup({
  form,
  group,
  groupIndex,
  onMoveDown,
  onMoveUp,
  onRemove,
  totalGroups,
  tokenType,
}: {
  form: Parameters<typeof CustomGroupsSection>[0]['form'];
  group: TokenTemplateCustomGroup;
  groupIndex: number;
  onMoveDown: () => void;
  onMoveUp: () => void;
  onRemove: () => void;
  totalGroups: number;
  tokenType: TokenTemplateType;
}) {
  const { t } = useLingui();

  return (
    <SortableItem className='min-w-0' dataTokenType={tokenType} id={group.id}>
      {({ handleProps, isDragging }) => (
        <div
          className={cn(
            'relative overflow-hidden rounded-lg border bg-linear-to-br from-card via-card to-muted/40 p-3 shadow-sm transition sm:p-4 md:hover:-translate-y-0.5 md:hover:shadow-md',
            tokenTypeEditorSurfaceClasses,
            isDragging && 'shadow-lg'
          )}
          data-token-type={tokenType}>
          <div
            className={cn(
              'absolute inset-y-0 left-0 w-1',
              tokenTypeEditorRailClasses
            )}
            data-token-type={tokenType}
          />
          <form.AppField
            name={`metadata.customGroups[${groupIndex}].items`}
            mode='array'>
            {(itemsField) => {
              const items = itemsField.state.value;
              const setItemOrder = (index: number) =>
                form.setFieldValue(
                  `metadata.customGroups[${groupIndex}].items[${index}].order`,
                  index
                );
              const addRow = () => {
                itemsField.pushValue(createCustomGroupItem(items.length));
              };
              const removeRow = (itemIndex: number) =>
                removeOrderedItem(
                  itemIndex,
                  items.length,
                  (index) => itemsField.removeValue(index),
                  setItemOrder
                );
              const moveRow = (from: number, to: number) => {
                itemsField.moveValue(from, to);
                syncOrderedIndexes(items.length, setItemOrder);
              };

              return (
                <>
                  <div className='grid min-w-0 gap-3 pl-1 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-end'>
                    <div className='flex min-w-0 items-center justify-between gap-2 lg:block'>
                      <ResponsiveReorderControls
                        canMoveDown={groupIndex < totalGroups - 1}
                        canMoveUp={groupIndex > 0}
                        handleProps={handleProps}
                        label={t`Reorder group`}
                        onMoveDown={onMoveDown}
                        onMoveUp={onMoveUp}
                      />
                      <IconButton
                        className='lg:hidden'
                        label={t`Remove group`}
                        onClick={onRemove}
                      />
                    </div>
                    <form.AppField
                      name={`metadata.customGroups[${groupIndex}].name`}>
                      {({ TextField }) => (
                        <TextField
                          className='h-10 bg-background/80 font-medium'
                          label={t`Group Name`}
                          placeholder={t`Group name`}
                        />
                      )}
                    </form.AppField>
                    <div className='flex w-full items-center justify-end gap-2 lg:w-auto'>
                      <Button
                        className={cn(
                          'min-w-0 flex-1 bg-background/80 lg:flex-none',
                          tokenTypeEditorAccentClasses
                        )}
                        data-token-type={tokenType}
                        onClick={addRow}
                        type='button'
                        variant='outline'>
                        <ListPlus className='size-4' />
                        <Trans>Add Item</Trans>
                      </Button>
                      <IconButton
                        className='hidden lg:flex'
                        label={t`Remove group`}
                        onClick={onRemove}
                      />
                    </div>
                  </div>
                  <CustomGroupRows
                    addRow={addRow}
                    form={form}
                    groupId={group.id}
                    groupIndex={groupIndex}
                    items={items}
                    moveRow={moveRow}
                    removeRow={removeRow}
                    tokenType={tokenType}
                  />
                </>
              );
            }}
          </form.AppField>
        </div>
      )}
    </SortableItem>
  );
}

function CustomGroupRows({
  addRow,
  form,
  groupId,
  groupIndex,
  items,
  moveRow,
  removeRow,
  tokenType,
}: {
  addRow: () => void;
  form: Parameters<typeof CustomGroupsSection>[0]['form'];
  groupId: string;
  groupIndex: number;
  items: TokenTemplateCustomGroupItem[];
  moveRow: (from: number, to: number) => void;
  removeRow: (itemIndex: number) => void;
  tokenType: TokenTemplateType;
}) {
  const sensors = useSortableItemSensors();
  const handleDragEnd = createSortableDragEndHandler(items, moveRow);

  if (items.length === 0) {
    return (
      <div className='mt-4 pl-1 lg:pl-13'>
        <button
          className='flex min-h-16 w-full items-center justify-center gap-2 rounded-md border border-dashed bg-background/55 px-3 text-muted-foreground text-sm transition hover:bg-accent hover:text-accent-foreground'
          onClick={addRow}
          type='button'>
          <ListPlus className='size-4' />
          <Trans>Add Item</Trans>
        </button>
      </div>
    );
  }

  return (
    <DndContext
      collisionDetection={closestCenter}
      id={`token-template-custom-group-${groupId}-items-dnd`}
      onDragEnd={handleDragEnd}
      sensors={sensors}>
      <SortableContext
        items={items.map((item) => item.id)}
        strategy={verticalListSortingStrategy}>
        <div className='mt-4 grid gap-3 pl-1 lg:pl-13'>
          {items.map((item, itemIndex) => (
            <SortableItem
              className='min-w-0'
              dataTokenType={tokenType}
              id={item.id}
              key={item.id}>
              {({ handleProps, isDragging }) => (
                <CustomGroupRow
                  form={form}
                  groupIndex={groupIndex}
                  handleProps={handleProps}
                  isDragging={isDragging}
                  itemIndex={itemIndex}
                  onMoveDown={() => moveRow(itemIndex, itemIndex + 1)}
                  onMoveUp={() => moveRow(itemIndex, itemIndex - 1)}
                  onRemove={() => removeRow(itemIndex)}
                  totalItems={items.length}
                  tokenType={tokenType}
                />
              )}
            </SortableItem>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

function CustomGroupRow({
  form,
  groupIndex,
  handleProps,
  isDragging,
  itemIndex,
  onMoveDown,
  onMoveUp,
  onRemove,
  totalItems,
  tokenType,
}: {
  form: Parameters<typeof CustomGroupsSection>[0]['form'];
  groupIndex: number;
  handleProps: ButtonHTMLAttributes<HTMLButtonElement>;
  isDragging: boolean;
  itemIndex: number;
  onMoveDown: () => void;
  onMoveUp: () => void;
  onRemove: () => void;
  totalItems: number;
  tokenType: TokenTemplateType;
}) {
  const { t } = useLingui();

  return (
    <div
      className={cn(
        'grid min-w-0 gap-3 rounded-md border bg-background/75 p-3 shadow-xs transition lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center lg:border-x-0 lg:border-y-0 lg:border-l-2 lg:bg-transparent lg:p-0 lg:pl-3 lg:shadow-none',
        isDragging && 'bg-background shadow-md',
        tokenTypeEditorSurfaceClasses
      )}
      data-token-type={tokenType}>
      <div className='flex min-w-0 items-center justify-between gap-2 lg:block'>
        <ResponsiveReorderControls
          canMoveDown={itemIndex < totalItems - 1}
          canMoveUp={itemIndex > 0}
          handleProps={handleProps}
          label={t`Reorder row`}
          onMoveDown={onMoveDown}
          onMoveUp={onMoveUp}
        />
        <IconButton
          className='lg:hidden'
          label={t`Remove row`}
          onClick={onRemove}
        />
      </div>
      <div className='pb-4'>
        <form.AppField
          name={`metadata.customGroups[${groupIndex}].items[${itemIndex}].key`}>
          {({ TextField }) => (
            <TextField
              className='h-10 bg-background/80'
              label={t`Key`}
              placeholder={t`Key`}
            />
          )}
        </form.AppField>
      </div>
      <div className='pb-4'>
        <form.AppField
          name={`metadata.customGroups[${groupIndex}].items[${itemIndex}].value`}>
          {({ TextField }) => (
            <TextField
              className='h-10 bg-background/80'
              label={t`Value`}
              placeholder={t`Value`}
            />
          )}
        </form.AppField>
      </div>
      <div className='flex justify-end'>
        <IconButton
          className='hidden lg:flex'
          label={t`Remove row`}
          onClick={onRemove}
        />
      </div>
    </div>
  );
}
