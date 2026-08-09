import { Trans, useLingui } from '@lingui/react/macro';
import { Hash, MoreHorizontal, NotebookText } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type {
  TokenTemplateForm,
  TokenTemplateType,
} from '@/db/schemas/token-template/validation';
import { tokenTemplateFormSchema } from '@/db/schemas/token-template/validation';
import { cn } from '@/utils';
import { withForm } from '@/utils/form';
import { getFieldErrorMessage } from '@/utils/form-errors';
import {
  tokenTypeEditorAccentClasses,
  tokenTypeEditorSurfaceClasses,
} from '@/utils/token-sheet-styles';

import { EmptyState, IconButton, SectionHeader } from './sheet-controls';

interface TokenTemplateSectionProps {
  tokenType: TokenTemplateType;
}

export const ExtrasSection = withForm({
  defaultValues: {} as TokenTemplateForm,
  props: {} as TokenTemplateSectionProps,
  validators: {
    onDynamic: tokenTemplateFormSchema,
  },
  render: function ExtrasSection({ form, tokenType }) {
    const { t } = useLingui();
    const [editingTagIndex, setEditingTagIndex] = useState<number | null>(null);

    return (
      <form.AppField name='metadata.extras.tags' mode='array'>
        {(tagsField) => {
          const tags = tagsField.state.value;
          const addTag = () => {
            tagsField.pushValue('');
            setEditingTagIndex(tags.length);
          };
          const removeTag = (index: number) => {
            tagsField.removeValue(index);
            setEditingTagIndex((current) => {
              if (current === null || current === index) return null;
              return current > index ? current - 1 : current;
            });
          };

          return (
            <div>
              <SectionHeader
                actionLabel={<Trans>Add Tag</Trans>}
                description={
                  <Trans>
                    Extra notes and searchable labels for template browsing.
                  </Trans>
                }
                icon={MoreHorizontal}
                onAdd={addTag}
                tokenType={tokenType}
                title={<Trans>Extras</Trans>}
              />
              <div className='grid gap-4 pt-4'>
                <div
                  className={cn(
                    'grid gap-3 rounded-lg border bg-linear-to-br from-card via-card to-muted/40 p-3 shadow-sm sm:p-4',
                    tokenTypeEditorSurfaceClasses
                  )}
                  data-token-type={tokenType}>
                  <div className='flex items-center gap-3'>
                    <div
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-md border',
                        tokenTypeEditorAccentClasses
                      )}
                      data-token-type={tokenType}>
                      <NotebookText className='size-4' />
                    </div>
                    <Label className='font-medium text-sm'>
                      <Trans>Notes</Trans>
                    </Label>
                  </div>
                  <form.AppField name='metadata.extras.notes'>
                    {({ TextareaField }) => (
                      <TextareaField
                        className='min-h-36 bg-background/80'
                        placeholder={t`Private template notes`}
                        required={false}
                      />
                    )}
                  </form.AppField>
                </div>
                <div className='grid gap-2'>
                  <Label className='text-muted-foreground text-xs'>
                    <Trans>Tags</Trans>
                  </Label>
                  {tags.length === 0 ? (
                    <EmptyState icon={Hash} tokenType={tokenType}>
                      <Trans>No tags yet. Add one to get started.</Trans>
                    </EmptyState>
                  ) : (
                    <div className='flex flex-wrap gap-2'>
                      {tags.map((_, index) => (
                        <TagField
                          form={form}
                          index={index}
                          isEditing={editingTagIndex === index}
                          key={index}
                          onEdit={() => setEditingTagIndex(index)}
                          onRemove={() => removeTag(index)}
                          onStopEditing={() => setEditingTagIndex(null)}
                          tokenType={tokenType}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        }}
      </form.AppField>
    );
  },
});

function TagField({
  form,
  index,
  isEditing,
  onEdit,
  onRemove,
  onStopEditing,
  tokenType,
}: {
  form: Parameters<typeof ExtrasSection>[0]['form'];
  index: number;
  isEditing: boolean;
  onEdit: () => void;
  onRemove: () => void;
  onStopEditing: () => void;
  tokenType: TokenTemplateType;
}) {
  const { t } = useLingui();

  return (
    <form.AppField name={`metadata.extras.tags[${index}]` as const}>
      {(tagField) => {
        const error = getFieldErrorMessage(tagField);

        return (
          <div
            className={cn(
              'grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2',
              error && 'border-destructive'
            )}>
            <div className='grid gap-2'>
              {isEditing ? (
                <Input
                  aria-invalid={Boolean(error)}
                  autoFocus
                  className={cn(
                    'h-8 bg-background/80 px-2 font-medium shadow-none',
                    error && 'border-destructive focus-visible:ring-destructive'
                  )}
                  onBlur={onStopEditing}
                  onChange={(event) =>
                    tagField.handleChange(event.target.value)
                  }
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing) return;
                    if (event.key === 'Enter' || event.key === 'Escape') {
                      event.currentTarget.blur();
                    }
                  }}
                  placeholder={t`Tag`}
                  value={tagField.state.value}
                />
              ) : (
                <button
                  onDoubleClick={onEdit}
                  onKeyDown={(event) => {
                    event.preventDefault();
                    if (event.key === 'Enter') {
                      onEdit();
                    }
                  }}
                  type='button'>
                  <Badge
                    className={cn(
                      'h-8 min-w-0 max-w-full justify-start px-2 text-left font-medium text-sm transition hover:bg-accent hover:text-accent-foreground',
                      tokenTypeEditorAccentClasses,
                      error &&
                        'border-destructive bg-destructive/10 text-destructive'
                    )}
                    data-token-type={tokenType}
                    variant='outline'>
                    <span className='truncate'>
                      {tagField.state.value.trim() || t`Tag`}
                    </span>
                  </Badge>
                </button>
              )}
              {error && (
                <p className='font-medium text-destructive text-sm'>{error}</p>
              )}
            </div>
            <IconButton label={t`Remove tag`} onClick={onRemove} />
          </div>
        );
      }}
    </form.AppField>
  );
}
