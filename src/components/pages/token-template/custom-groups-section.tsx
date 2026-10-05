import { closestCenter, DndContext } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useLingui } from '@lingui/react/macro';
import { Boxes, ListPlus, Maximize2, Minimize2, Plus } from 'lucide-react';
import { type ButtonHTMLAttributes, useState } from 'react';

import { Button } from '@/components/ui/button';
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
  tokenTypeAccentClasses,
  tokenTypeEditorAccentClasses,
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
    const { t } = useLingui();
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
            <section className='folio-panel group/panel @container min-w-0 rounded-folio-panel border border-folio-rule bg-folio-paper p-4 text-folio-ink shadow-[inset_0_0_0_3px_var(--color-folio-paper),inset_0_0_0_4px_var(--border)]'>
              <SectionHeader
                actionLabel={t`Add Group`}
                description={t`Group your stats, skills, and traits.`}
                icon={Boxes}
                onAdd={() =>
                  groupsField.pushValue(createCustomGroup(groups.length))
                }
                tokenType={tokenType}
                title={t`Attributes`}
              />
              {groups.length === 0 ? (
                <EmptyState icon={Boxes} tokenType={tokenType}>
                  {t`No custom groups yet. Add one to get started.`}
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
                    <>
                      <div className='grid gap-4'>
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
                    </>
                  </SortableContext>
                </DndContext>
              )}
            </section>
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
            'folio-entry relative min-w-0 rounded-folio-panel border border-folio-rule bg-folio-soft p-3',
            tokenTypeAccentClasses,
            isDragging && 'shadow-lg'
          )}
          data-token-type={tokenType}>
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
                  <div className='grid min-w-0 gap-3'>
                    <div className='col-span-full flex items-center justify-between gap-2'>
                      <ResponsiveReorderControls
                        canMoveDown={groupIndex < totalGroups - 1}
                        canMoveUp={groupIndex > 0}
                        handleProps={handleProps}
                        label={t`Reorder group`}
                        onMoveDown={onMoveDown}
                        onMoveUp={onMoveUp}
                      />
                      <IconButton label={t`Remove group`} onClick={onRemove} />
                    </div>
                    <form.AppField
                      name={`metadata.customGroups[${groupIndex}].name`}>
                      {({ TextField }) => (
                        <TextField
                          className='dnd-input h-10 font-medium'
                          label={t`Group Name`}
                          placeholder={t`Group name`}
                        />
                      )}
                    </form.AppField>
                    <div className='flex flex-wrap items-center justify-between gap-2'>
                      <Button
                        className={cn(tokenTypeEditorAccentClasses)}
                        data-token-type={tokenType}
                        onClick={addRow}
                        type='button'
                        size='sm'
                        variant='ghost'>
                        <Plus className='size-4' />
                        {t`Add Item`}
                      </Button>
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
  const { t } = useLingui();
  const sensors = useSortableItemSensors();
  const handleDragEnd = createSortableDragEndHandler(items, moveRow);

  if (items.length === 0) {
    return (
      <div className='mt-3'>
        <button
          className='flex min-h-16 w-full items-center justify-center gap-2 rounded-md border border-dashed bg-background/55 px-3 text-sm text-muted-foreground transition hover:bg-accent hover:text-accent-foreground'
          onClick={addRow}
          type='button'>
          <ListPlus className='size-4' />
          {t`Add Item`}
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
        <div className='mt-4 grid gap-3'>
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
  const [inline, setInline] = useState(false);
  const toggleLabel = inline
    ? t`Expand value to textarea`
    : t`Move value inline with attribute`;

  return (
    <div
      className={cn(
        'grid gap-2 rounded-sm',
        tokenTypeAccentClasses,
        isDragging && 'bg-background shadow-md'
      )}
      data-token-type={tokenType}>
      <div className='col-span-full flex items-center justify-between gap-2'>
        <ResponsiveReorderControls
          canMoveDown={itemIndex < totalItems - 1}
          canMoveUp={itemIndex > 0}
          handleProps={handleProps}
          label={t`Reorder row`}
          onMoveDown={onMoveDown}
          onMoveUp={onMoveUp}
        />
        <div className='flex items-center gap-2'>
          <Button
            aria-label={toggleLabel}
            aria-pressed={inline}
            title={toggleLabel}
            type='button'
            variant='ghost'
            size='icon'
            onClick={() => setInline((value) => !value)}
            className='size-8 shrink-0 text-muted-foreground hover:bg-accent hover:text-accent-foreground'>
            {inline ? (
              <Maximize2 className='size-3.5' />
            ) : (
              <Minimize2 className='size-3.5' />
            )}
          </Button>
          <IconButton label={t`Remove row`} onClick={onRemove} />
        </div>
      </div>
      {inline ? (
        <div className='grid grid-cols-2 gap-2'>
          <form.AppField
            name={`metadata.customGroups[${groupIndex}].items[${itemIndex}].key`}>
            {({ TextField }) => (
              <TextField
                className='dnd-input'
                label={t`Attribute`}
                placeholder={t`e.g. Strength`}
              />
            )}
          </form.AppField>
          <form.AppField
            name={`metadata.customGroups[${groupIndex}].items[${itemIndex}].value`}>
            {({ TextField }) => (
              <TextField
                className='dnd-input bg-background/80'
                label={t`Value`}
                placeholder={t`Value`}
              />
            )}
          </form.AppField>
        </div>
      ) : (
        <>
          <form.AppField
            name={`metadata.customGroups[${groupIndex}].items[${itemIndex}].key`}>
            {({ TextField }) => (
              <TextField
                className='dnd-input w-1/2'
                label={t`Attribute`}
                placeholder={t`e.g. Strength`}
              />
            )}
          </form.AppField>
          <form.AppField
            name={`metadata.customGroups[${groupIndex}].items[${itemIndex}].value`}>
            {({ TextareaField }) => (
              <TextareaField
                className='bg-background/80'
                label={t`Value`}
                placeholder={t`Value`}
              />
            )}
          </form.AppField>
        </>
      )}
    </div>
  );
}
