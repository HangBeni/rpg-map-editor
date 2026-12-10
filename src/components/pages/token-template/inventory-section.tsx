import { closestCenter, DndContext } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useLingui } from '@lingui/react/macro';
import { Package } from 'lucide-react';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import type {
  TokenTemplateForm,
  TokenTemplateInventoryItem,
  TokenTemplateType,
} from '@/db/schemas/token-template/validation';
import { tokenTemplateFormSchema } from '@/db/schemas/token-template/validation';
import { cn } from '@/utils';
import { withForm } from '@/utils/form';
import { getFieldErrorMessage } from '@/utils/form-errors';
import { tokenTypeAccentClasses } from '@/utils/token-sheet-styles';
import { createInventoryItem } from '@/utils/token-template';

import {
  createOrderedListActions,
  ResponsiveReorderControls,
  SortableItem,
  useSortableItemSensors,
} from '../sortable-list';
import {
  InventoryItemPortrait,
  type InventoryPortraitContext,
} from './inventory-item-portrait';
import { EmptyState, RemoveButton, SectionHeader } from './sheet-controls';
import { TokenImportDialog } from './token-import-dialog';

interface TokenTemplateSectionProps {
  tokenType: TokenTemplateType;
  portraitContext?: InventoryPortraitContext;
}

export const InventorySection = withForm({
  defaultValues: {} as TokenTemplateForm,
  props: {} as TokenTemplateSectionProps,
  validators: {
    onDynamic: tokenTemplateFormSchema,
  },
  render: function InventorySection({ form, tokenType, portraitContext }) {
    const { t } = useLingui();
    const sensors = useSortableItemSensors();

    return (
      <form.AppField name='metadata.inventory' mode='array'>
        {(inventoryField) => {
          const items = inventoryField.state.value;
          const setOrder = (index: number) =>
            form.setFieldValue(`metadata.inventory[${index}].order`, index);
          const {
            move: moveItem,
            remove: removeItem,
            onDragEnd: handleDragEnd,
          } = createOrderedListActions(items, inventoryField, setOrder);

          return (
            <section className='@container min-w-0 rounded-folio-panel border border-folio-rule bg-folio-paper p-4 text-folio-ink shadow-[inset_0_0_0_3px_var(--color-folio-paper),inset_0_0_0_4px_var(--border)]'>
              <SectionHeader
                actionLabel={t`Add Item`}
                description={t`Equipment, treasure, and supplies.`}
                icon={Package}
                onAdd={() =>
                  inventoryField.pushValue(createInventoryItem(items.length))
                }
                secondaryAction={
                  <TokenImportDialog
                    compact
                    onImportItems={(imported) => {
                      form.setFieldValue('metadata.inventory', (current) => [
                        ...current,
                        ...imported.map((item, index) => ({
                          ...item,
                          order: current.length + index,
                        })),
                      ]);
                    }}
                  />
                }
                tokenType={tokenType}
                title={t`Inventory`}
              />
              {items.length === 0 ? (
                <EmptyState icon={Package} tokenType={tokenType}>
                  {t`No inventory items yet. Add one to get started.`}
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
                      <div className='grid gap-3'>
                        {items.map((item, index) => (
                          <InventoryItem
                            form={form}
                            index={index}
                            item={item}
                            portraitContext={portraitContext}
                            key={item.id}
                            onMoveDown={() => moveItem(index, index + 1)}
                            onMoveUp={() => moveItem(index, index - 1)}
                            onRemove={() => removeItem(index)}
                            totalItems={items.length}
                            tokenType={tokenType}
                          />
                        ))}
                      </div>
                    </Accordion>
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

function InventoryItem({
  form,
  index,
  item,
  portraitContext,
  onMoveDown,
  onMoveUp,
  onRemove,
  totalItems,
  tokenType,
}: {
  form: Parameters<typeof InventorySection>[0]['form'];
  index: number;
  item: TokenTemplateInventoryItem;
  portraitContext?: InventoryPortraitContext;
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
            'relative min-w-0 border-t border-border py-3',
            tokenTypeAccentClasses,
            isDragging && 'shadow-lg'
          )}
          data-token-type={tokenType}>
          <div className='grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 gap-x-3 @lg:grid-cols-[auto_auto_minmax(0,1fr)_auto_auto]'>
            <ResponsiveReorderControls
              canMoveDown={index < totalItems - 1}
              canMoveUp={index > 0}
              handleProps={handleProps}
              label={t`Reorder item`}
              onMoveDown={onMoveDown}
              onMoveUp={onMoveUp}
            />

            <div className='grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-3 @lg:col-span-2'>
              <div className='relative flex min-w-0 items-end gap-2'>
                {item.iconAssetId && (
                  <InventoryItemPortrait
                    id={item.iconAssetId}
                    context={portraitContext}
                  />
                )}
                <form.AppField
                  name={`metadata.inventory[${index}].name` as const}>
                  {({ TextField }) => (
                    <TextField
                      className='dnd-input'
                      label={t`Name`}
                      placeholder={t`Item name`}
                    />
                  )}
                </form.AppField>
              </div>
              <div className='flex min-w-0 flex-col items-end justify-end'>
                <form.AppField
                  name={`metadata.inventory[${index}].quantity` as const}>
                  {(quantityField) => {
                    const error = getFieldErrorMessage(quantityField);
                    return (
                      <div className='relative flex flex-col items-end'>
                        <quantityField.QuantityStepperField
                          min={0}
                          stretch={false}
                        />
                        {error && (
                          <p className='absolute top-full right-0 mt-1 text-xs font-medium text-destructive'>
                            {error}
                          </p>
                        )}
                      </div>
                    );
                  }}
                </form.AppField>
              </div>
            </div>

            <RemoveButton label={t`Remove item`} onClick={onRemove} />
          </div>
          <AccordionItem className='min-w-0 border-0' value={item.id}>
            <form.AppField name={`metadata.inventory[${index}].notes` as const}>
              {(notesField) => {
                const { TextareaField } = notesField;
                const error = getFieldErrorMessage(notesField);
                return (
                  <>
                    <AccordionTrigger
                      className={cn(
                        'items-center py-1.5 text-sm font-normal hover:text-foreground hover:no-underline',
                        error && 'text-destructive hover:text-destructive'
                      )}>
                      {t`Notes`}
                    </AccordionTrigger>
                    <AccordionContent className='grid gap-2 pt-1 pb-2'>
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
        </div>
      )}
    </SortableItem>
  );
}
