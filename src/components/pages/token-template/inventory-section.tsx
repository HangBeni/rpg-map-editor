import { closestCenter, DndContext } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Trans, useLingui } from '@lingui/react/macro';
import { Minus, Package, Plus } from 'lucide-react';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import type {
  TokenTemplateForm,
  TokenTemplateInventoryItem,
  TokenTemplateType,
} from '@/db/schemas/token-template/validation';
import { tokenTemplateFormSchema } from '@/db/schemas/token-template/validation';
import { cn } from '@/utils';
import { withForm } from '@/utils/form';
import { getFieldErrorMessage } from '@/utils/form-errors';
import {
  tokenTypeEditorRailClasses,
  tokenTypeEditorSurfaceClasses,
} from '@/utils/token-sheet-styles';
import { createInventoryItem } from '@/utils/token-template';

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

export const InventorySection = withForm({
  defaultValues: {} as TokenTemplateForm,
  props: {} as TokenTemplateSectionProps,
  validators: {
    onDynamic: tokenTemplateFormSchema,
  },
  render: function InventorySection({ form, tokenType }) {
    const sensors = useSortableItemSensors();

    return (
      <form.AppField name='metadata.inventory' mode='array'>
        {(inventoryField) => {
          const items = inventoryField.state.value;
          const setOrder = (index: number) =>
            form.setFieldValue(`metadata.inventory[${index}].order`, index);
          const moveItem = (from: number, to: number) => {
            inventoryField.moveValue(from, to);
            syncOrderedIndexes(items.length, setOrder);
          };
          const handleDragEnd = createSortableDragEndHandler(items, moveItem);
          const removeItem = (index: number) =>
            removeOrderedItem(
              index,
              items.length,
              (itemIndex) => inventoryField.removeValue(itemIndex),
              setOrder
            );

          return (
            <div>
              <SectionHeader
                actionLabel={<Trans>Add Item</Trans>}
                description={
                  <Trans>Orderable items with quantity and notes.</Trans>
                }
                icon={Package}
                onAdd={() =>
                  inventoryField.pushValue(createInventoryItem(items.length))
                }
                tokenType={tokenType}
                title={<Trans>Inventory</Trans>}
              />
              {items.length === 0 ? (
                <EmptyState icon={Package} tokenType={tokenType}>
                  <Trans>No inventory items yet. Add one to get started.</Trans>
                </EmptyState>
              ) : (
                <DndContext
                  collisionDetection={closestCenter}
                  id='token-template-inventory-dnd'
                  onDragEnd={handleDragEnd}
                  sensors={sensors}>
                  <SortableContext
                    items={items.map((item) => item.id)}
                    strategy={verticalListSortingStrategy}>
                    <Accordion type='multiple'>
                      <ScrollArea>
                        <div className='grid max-h-[50dvh] gap-3 pt-4'>
                          {items.map((item, index) => (
                            <InventoryItem
                              form={form}
                              index={index}
                              item={item}
                              key={item.id}
                              onMoveDown={() => moveItem(index, index + 1)}
                              onMoveUp={() => moveItem(index, index - 1)}
                              onRemove={() => removeItem(index)}
                              totalItems={items.length}
                              tokenType={tokenType}
                            />
                          ))}
                        </div>
                      </ScrollArea>
                    </Accordion>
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

function InventoryItem({
  form,
  index,
  item,
  onMoveDown,
  onMoveUp,
  onRemove,
  totalItems,
  tokenType,
}: {
  form: Parameters<typeof InventorySection>[0]['form'];
  index: number;
  item: TokenTemplateInventoryItem;
  onMoveDown: () => void;
  onMoveUp: () => void;
  onRemove: () => void;
  totalItems: number;
  tokenType: TokenTemplateType;
}) {
  const { t } = useLingui();

  return (
    <SortableItem className='min-w-0' dataTokenType={tokenType} id={item.id}>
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
          <div className='grid min-w-0 gap-3 pl-1 lg:grid-cols-[auto_minmax(0,1fr)_10rem_auto] lg:items-start'>
            <div className='flex min-w-0 items-center justify-between gap-2 lg:block'>
              <ResponsiveReorderControls
                canMoveDown={index < totalItems - 1}
                canMoveUp={index > 0}
                handleProps={handleProps}
                label={t`Reorder item`}
                onMoveDown={onMoveDown}
                onMoveUp={onMoveUp}
              />
              <IconButton
                className='lg:hidden'
                label={t`Remove item`}
                onClick={onRemove}
              />
            </div>
            <form.AppField name={`metadata.inventory[${index}].name` as const}>
              {({ TextField }) => (
                <TextField
                  className='h-10 bg-background/80 font-medium'
                  label={t`Name`}
                  placeholder={t`Item name`}
                />
              )}
            </form.AppField>
            <AccordionItem
              className='min-w-0 border-0 lg:col-span-2 lg:col-start-2 lg:row-start-2'
              value={item.id}>
              <form.AppField
                name={`metadata.inventory[${index}].notes` as const}>
                {(notesField) => {
                  const { TextareaField } = notesField;
                  const error = getFieldErrorMessage(notesField);
                  return (
                    <>
                      <AccordionTrigger
                        className={cn(
                          'pt-1',
                          error && 'text-destructive hover:text-destructive'
                        )}>
                        <Trans>Notes</Trans>
                      </AccordionTrigger>
                      <AccordionContent className='grid gap-2 pt-2 pb-0'>
                        <TextareaField
                          className='min-h-24 bg-background/80'
                          placeholder={t`Notes`}
                          required={false}
                        />
                      </AccordionContent>
                    </>
                  );
                }}
              </form.AppField>
            </AccordionItem>
            <div className='grid min-w-0 gap-2 lg:col-start-3 lg:row-start-1'>
              <Label className='text-muted-foreground text-xs'>
                <Trans>Quantity</Trans>
              </Label>
              <form.AppField
                name={`metadata.inventory[${index}].quantity` as const}>
                {(quantityField) => {
                  const error = getFieldErrorMessage(quantityField);
                  const updateQuantity = (quantity: number) => {
                    if (!Number.isFinite(quantity)) return;
                    quantityField.handleChange(Math.max(0, quantity));
                  };

                  return (
                    <>
                      <div
                        className={cn(
                          'grid grid-cols-[2.25rem_minmax(0,1fr)_2.25rem] overflow-hidden rounded-md border bg-background/80 shadow-xs',
                          error && 'border-destructive'
                        )}>
                        <Button
                          aria-label={t`Decrease quantity`}
                          className='h-10 rounded-none border-0 border-r bg-transparent text-muted-foreground shadow-none hover:bg-muted/70 hover:text-foreground'
                          onClick={() =>
                            updateQuantity(quantityField.state.value - 1)
                          }
                          size='icon'
                          type='button'
                          variant='ghost'>
                          <Minus className='size-4' />
                        </Button>
                        <Input
                          aria-invalid={Boolean(error)}
                          className={cn(
                            'h-10 rounded-none border-0 bg-transparent text-center font-semibold tabular-nums shadow-none focus-visible:ring-0',
                            error &&
                              'text-destructive focus-visible:ring-destructive'
                          )}
                          onChange={(event) =>
                            updateQuantity(Number(event.target.value))
                          }
                          type='number'
                          value={quantityField.state.value}
                        />
                        <Button
                          aria-label={t`Increase quantity`}
                          className='h-10 rounded-none border-0 border-l bg-transparent text-muted-foreground shadow-none hover:bg-muted/70 hover:text-foreground'
                          onClick={() =>
                            updateQuantity(quantityField.state.value + 1)
                          }
                          size='icon'
                          type='button'
                          variant='ghost'>
                          <Plus className='size-4' />
                        </Button>
                      </div>
                      {error && (
                        <p className='font-medium text-destructive text-sm'>
                          {error}
                        </p>
                      )}
                    </>
                  );
                }}
              </form.AppField>
            </div>
            <IconButton
              className='hidden lg:col-start-4 lg:row-start-1 lg:flex'
              label={t`Remove item`}
              onClick={onRemove}
            />
          </div>
        </div>
      )}
    </SortableItem>
  );
}
