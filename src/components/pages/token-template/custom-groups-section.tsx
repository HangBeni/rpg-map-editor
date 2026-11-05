import { closestCenter, DndContext } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useLingui } from '@lingui/react/macro';
import {
  Boxes,
  Eye,
  EyeOff,
  ListPlus,
  Maximize2,
  Minimize2,
  Plus,
} from 'lucide-react';
import {
  type ButtonHTMLAttributes,
  type ReactNode,
  useState,
} from 'react';

import { Button } from '@/components/ui/button';
import type {
  TokenTemplateCustomGroup,
  TokenTemplateForm,
  TokenTemplateType,
} from '@/db/schemas/token-template/validation';
import { tokenTemplateFormSchema } from '@/db/schemas/token-template/validation';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form-context';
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
  createOrderedListActions,
  createSortableDragEndHandler,
  ResponsiveReorderControls,
  SortableItem,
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
          const {
            move: moveGroup,
            remove: removeGroup,
            onDragEnd: handleDragEnd,
          } = createOrderedListActions(groups, groupsField, setOrder);

          return (
            <section className='group/panel @container min-w-0 rounded-folio-panel border border-folio-rule bg-folio-paper p-4 text-folio-ink shadow-[inset_0_0_0_3px_var(--color-folio-paper),inset_0_0_0_4px_var(--border)]'>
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
                    <div className='grid gap-2'>
                      {groups.map((group, groupIndex) => (
                        <CustomGroup
                          form={form}
                          group={group}
                          groupIndex={groupIndex}
                          key={group.id}
                          onMoveDown={() =>
                            moveGroup(groupIndex, groupIndex + 1)
                          }
                          onMoveUp={() => moveGroup(groupIndex, groupIndex - 1)}
                          onRemove={() => removeGroup(groupIndex)}
                          totalGroups={groups.length}
                          tokenType={tokenType}
                        />
                      ))}
                    </div>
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
  const itemSensors = useSortableItemSensors();

  return (
    <SortableItem className='min-w-0' dataTokenType={tokenType} id={group.id}>
      {({ handleProps, isDragging }) => (
        <div
          className={cn(
            'relative min-w-0 rounded-folio-panel border border-folio-rule bg-folio-paper p-3',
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
              const { move: moveRow, remove: removeRow } =
                createOrderedListActions(items, itemsField, setItemOrder);
              const handleItemDragEnd = createSortableDragEndHandler(
                items,
                moveRow
              );

              return (
                <>
                  <div className='grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 gap-x-3'>
                    <ResponsiveReorderControls
                      canMoveDown={groupIndex < totalGroups - 1}
                      canMoveUp={groupIndex > 0}
                      handleProps={handleProps}
                      label={t`Reorder group`}
                      onMoveDown={onMoveDown}
                      onMoveUp={onMoveUp}
                    />
                    <div className='relative min-w-0'>
                      <form.AppField
                        name={`metadata.customGroups[${groupIndex}].name`}>
                        {({ TextField }) => (
                          <TextField
                            aria-label={t`Group name`}
                            className='dnd-input h-10 font-medium'
                            placeholder={t`Group name`}
                          />
                        )}
                      </form.AppField>
                    </div>
                    <IconButton label={t`Remove group`} onClick={onRemove} />
                  </div>
                  <div className='mt-2 flex flex-col gap-1.5'>
                    {items.length === 0 ? (
                      <button
                        className='flex h-10 w-full items-center justify-center gap-2 rounded-md border border-dashed bg-background/55 px-3 text-sm text-muted-foreground transition hover:bg-accent hover:text-accent-foreground'
                        onClick={addRow}
                        type='button'>
                        <ListPlus className='size-4' />
                        {t`Add Item`}
                      </button>
                    ) : (
                      <>
                        <DndContext
                          collisionDetection={closestCenter}
                          id={`token-template-custom-group-${group.id}-items-dnd`}
                          onDragEnd={handleItemDragEnd}
                          sensors={itemSensors}>
                          <SortableContext
                            items={items.map((item) => item.id)}
                            strategy={verticalListSortingStrategy}>
                            <div className='grid gap-1.5'>
                              {items.map((item, itemIndex) => (
                                <SortableItem
                                  className='min-w-0'
                                  dataTokenType={tokenType}
                                  id={item.id}
                                  key={item.id}>
                                  {({
                                    handleProps: itemHandleProps,
                                    isDragging,
                                  }) => (
                                    <CustomGroupRow
                                      form={form}
                                      groupIndex={groupIndex}
                                      handleProps={itemHandleProps}
                                      isDragging={isDragging}
                                      itemIndex={itemIndex}
                                      onMoveDown={() =>
                                        moveRow(itemIndex, itemIndex + 1)
                                      }
                                      onMoveUp={() =>
                                        moveRow(itemIndex, itemIndex - 1)
                                      }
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
                      </>
                    )}
                  </div>
                </>
              );
            }}
          </form.AppField>
        </div>
      )}
    </SortableItem>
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
  const [inline, setInline] = useState(true);
  const toggleLabel = inline
    ? t`Expand value to textarea`
    : t`Move value inline with attribute`;

  return (
    <div
      className={cn(
        'min-w-0',
        tokenTypeAccentClasses,
        isDragging && 'bg-folio-paper shadow-md'
      )}
      data-token-type={tokenType}>
      <div className='grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1.5 gap-x-2 @lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto_auto]'>
        <ResponsiveReorderControls
          canMoveDown={itemIndex < totalItems - 1}
          canMoveUp={itemIndex > 0}
          handleProps={handleProps}
          label={t`Reorder row`}
          onMoveDown={onMoveDown}
          onMoveUp={onMoveUp}
        />
        <div className='grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-1.5 gap-x-2 @lg:col-span-3 @lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto_auto]'>
          <div className='relative col-span-full min-w-0 @lg:col-span-1'>
            <form.AppField
              name={`metadata.customGroups[${groupIndex}].items[${itemIndex}].key`}>
              {({ TextField }) => (
                <TextField
                  aria-label={t`Attribute`}
                  className='dnd-input'
                  placeholder={t`e.g. Strength`}
                />
              )}
            </form.AppField>
          </div>
          <div className='relative min-w-0'>
            <form.AppField
              name={`metadata.customGroups[${groupIndex}].items[${itemIndex}].value`}>
              {({ TextField, TextareaField }) =>
                inline ? (
                  <TextField
                    aria-label={t`Value`}
                    className='dnd-input'
                    placeholder={t`Value`}
                  />
                ) : (
                  <TextareaField
                    aria-label={t`Value`}
                    className='min-h-16 bg-transparent!'
                    placeholder={t`Value`}
                  />
                )
              }
            </form.AppField>
          </div>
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
          <form.AppField
            name={`metadata.customGroups[${groupIndex}].items[${itemIndex}].exclude`}>
            {() => (
              <BooleanIconField
                activeIcon={<EyeOff className='size-3.5' />}
                activeLabel={t`Excluded from sheet`}
                inactiveIcon={<Eye className='size-3.5' />}
                inactiveLabel={t`Included in sheet`}
              />
            )}
          </form.AppField>
        </div>
        <IconButton label={t`Remove row`} onClick={onRemove} />
      </div>
    </div>
  );
}

function BooleanIconField({
  activeIcon,
  activeLabel,
  inactiveIcon,
  inactiveLabel,
}: {
  activeIcon: ReactNode;
  activeLabel: string;
  inactiveIcon: ReactNode;
  inactiveLabel: string;
}) {
  const field = useFieldContext<boolean>();
  const active = !!field.state.value;
  const label = active ? activeLabel : inactiveLabel;

  return (
    <Button
      aria-label={label}
      aria-pressed={active}
      title={label}
      type='button'
      variant='ghost'
      size='icon'
      onClick={() => field.handleChange(!active)}
      className='size-8 shrink-0 text-muted-foreground hover:bg-accent hover:text-accent-foreground'>
      {active ? activeIcon : inactiveIcon}
    </Button>
  );
}
