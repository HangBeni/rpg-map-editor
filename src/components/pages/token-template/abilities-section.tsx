import { closestCenter, DndContext } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useLingui } from '@lingui/react/macro';
import { Sparkles } from 'lucide-react';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import type {
  TokenTemplateAbility,
  TokenTemplateForm,
  TokenTemplateType,
} from '@/db/schemas/token-template/validation';
import { tokenTemplateFormSchema } from '@/db/schemas/token-template/validation';
import { cn } from '@/utils';
import { withForm } from '@/utils/form';
import { getFieldErrorMessage } from '@/utils/form-errors';
import { createAbility } from '@/utils/token-template';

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

export const AbilitiesSection = withForm({
  defaultValues: {} as TokenTemplateForm,
  props: {} as TokenTemplateSectionProps,
  validators: {
    onDynamic: tokenTemplateFormSchema,
  },
  render: function AbilitiesSection({ form, tokenType }) {
    const { t } = useLingui();
    const sensors = useSortableItemSensors();

    return (
      <form.AppField name='metadata.abilities' mode='array'>
        {(abilitiesField) => {
          const items = abilitiesField.state.value;
          const setOrder = (index: number) =>
            form.setFieldValue(`metadata.abilities[${index}].order`, index);
          const moveAbility = (from: number, to: number) => {
            abilitiesField.moveValue(from, to);
            syncOrderedIndexes(items.length, setOrder);
          };
          const handleDragEnd = createSortableDragEndHandler(
            items,
            moveAbility
          );
          const removeAbility = (index: number) =>
            removeOrderedItem(
              index,
              items.length,
              (itemIndex) => abilitiesField.removeValue(itemIndex),
              setOrder
            );

          return (
            <section className='folio-panel group/panel @container min-w-0 rounded-folio-panel border border-folio-rule bg-folio-paper p-4 text-folio-ink shadow-[inset_0_0_0_3px_var(--color-folio-paper),inset_0_0_0_4px_var(--border)]'>
              <SectionHeader
                actionLabel={t`Add Ability`}
                description={t`Attacks, spells, and features.`}
                icon={Sparkles}
                onAdd={() =>
                  abilitiesField.pushValue(createAbility(items.length))
                }
                tokenType={tokenType}
                title={t`Abilities`}
              />
              {items.length === 0 ? (
                <EmptyState icon={Sparkles} tokenType={tokenType}>
                  {t`No abilities yet. Add one to get started.`}
                </EmptyState>
              ) : (
                <DndContext
                  collisionDetection={closestCenter}
                  id='token-template-abilities-dnd'
                  onDragEnd={handleDragEnd}
                  sensors={sensors}>
                  <SortableContext
                    items={items.map((item) => item.id)}
                    strategy={verticalListSortingStrategy}>
                    <>
                      <div className='min-w-0'>
                        <Accordion type='multiple'>
                          <div className='grid gap-3'>
                            {items.map((item, index) => (
                              <AbilityItem
                                form={form}
                                index={index}
                                item={item}
                                key={item.id}
                                onMoveDown={() => moveAbility(index, index + 1)}
                                onMoveUp={() => moveAbility(index, index - 1)}
                                onRemove={() => removeAbility(index)}
                                totalItems={items.length}
                                tokenType={tokenType}
                              />
                            ))}
                          </div>
                        </Accordion>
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

function AbilityItem({
  form,
  index,
  item,
  onMoveDown,
  onMoveUp,
  onRemove,
  totalItems,
  tokenType,
}: {
  form: Parameters<typeof AbilitiesSection>[0]['form'];
  index: number;
  item: TokenTemplateAbility;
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
          className={cn('folio-entry', isDragging && 'shadow-lg')}
          data-token-type={tokenType}>
          <div className='folio-ability-row grid grid-cols-[minmax(0,1fr)_5.5rem] items-start gap-3'>
            <div className='folio-row-tools col-span-full flex items-center justify-between gap-2'>
              <ResponsiveReorderControls
                canMoveDown={index < totalItems - 1}
                canMoveUp={index > 0}
                handleProps={handleProps}
                label={t`Reorder ability`}
                onMoveDown={onMoveDown}
                onMoveUp={onMoveUp}
              />
              <IconButton label={t`Remove ability`} onClick={onRemove} />
            </div>

            <form.AppField name={`metadata.abilities[${index}].name`}>
              {({ TextField }) => (
                <TextField
                  className='dnd-input h-10 font-medium'
                  label={t`Name`}
                  placeholder={t`Ability name`}
                />
              )}
            </form.AppField>
            <form.AppField name={`metadata.abilities[${index}].bonus`}>
              {({ TextField }) => (
                <TextField
                  className='dnd-input h-10 font-semibold'
                  label={t`Bonus`}
                  placeholder={t`Bonus`}
                  required={false}
                />
              )}
            </form.AppField>

            <AccordionItem
              className='col-span-full min-w-0 border-0'
              value={item.id}>
              <form.AppField name={`metadata.abilities[${index}].description`}>
                {(descriptionField) => {
                  const { TextareaField } = descriptionField;
                  const error = getFieldErrorMessage(descriptionField);
                  return (
                    <>
                      <AccordionTrigger
                        className={cn(
                          'pt-1',
                          error && 'text-destructive hover:text-destructive'
                        )}>
                        {t`Description`}
                      </AccordionTrigger>
                      <AccordionContent className='grid gap-2 pt-2 pb-0'>
                        <TextareaField
                          className='min-h-24 bg-background/80'
                          placeholder={t`Description`}
                          required={false}
                        />
                      </AccordionContent>
                    </>
                  );
                }}
              </form.AppField>
            </AccordionItem>
          </div>
        </div>
      )}
    </SortableItem>
  );
}
