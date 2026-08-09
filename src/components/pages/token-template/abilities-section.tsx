import { closestCenter, DndContext } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Trans, useLingui } from '@lingui/react/macro';
import { Sparkles } from 'lucide-react';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { ScrollArea } from '@/components/ui/scroll-area';
import type {
  TokenTemplateAbility,
  TokenTemplateForm,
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
            <div>
              <SectionHeader
                actionLabel={<Trans>Add Ability</Trans>}
                description={
                  <Trans>
                    Reusable actions, traits, or stat rows for this template.
                  </Trans>
                }
                icon={Sparkles}
                onAdd={() =>
                  abilitiesField.pushValue(createAbility(items.length))
                }
                tokenType={tokenType}
                title={<Trans>Abilities</Trans>}
              />
              {items.length === 0 ? (
                <EmptyState icon={Sparkles} tokenType={tokenType}>
                  <Trans>No abilities yet. Add one to get started.</Trans>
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
                    <ScrollArea>
                      <div className='max-h-96 pr-3'>
                        <Accordion type='multiple'>
                          <div className='grid gap-3 pt-4'>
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
          <div className='grid min-w-0 gap-3 pl-1 lg:grid-cols-[auto_minmax(0,1fr)_9rem_auto] lg:items-start'>
            <div className='flex min-w-0 items-center justify-between gap-2 lg:block'>
              <ResponsiveReorderControls
                canMoveDown={index < totalItems - 1}
                canMoveUp={index > 0}
                handleProps={handleProps}
                label={t`Reorder ability`}
                onMoveDown={onMoveDown}
                onMoveUp={onMoveUp}
              />
              <IconButton
                className='lg:hidden'
                label={t`Remove ability`}
                onClick={onRemove}
              />
            </div>

            <form.AppField name={`metadata.abilities[${index}].name`}>
              {({ TextField }) => (
                <TextField
                  className='h-10 bg-background/80 font-medium'
                  label={t`Name`}
                  placeholder={t`Ability name`}
                />
              )}
            </form.AppField>
            <form.AppField name={`metadata.abilities[${index}].bonus`}>
              {({ TextField }) => (
                <TextField
                  className='h-10 bg-background/80 font-semibold'
                  label={t`Bonus`}
                  placeholder={t`Bonus`}
                  required={false}
                />
              )}
            </form.AppField>
            <IconButton
              className='hidden lg:flex'
              label={t`Remove ability`}
              onClick={onRemove}
            />
            <AccordionItem
              className='min-w-0 border-0 lg:col-span-2 lg:col-start-2'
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
                        <Trans>Description</Trans>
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
