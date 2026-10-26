import { useLingui } from '@lingui/react/macro';
import { useHotkey } from '@tanstack/react-hotkeys';
import { useRef, useState, type ComponentProps } from 'react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NoteMarkdown } from '@/components/ui/note-markdown';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/utils';
import { useFieldContext } from '@/utils/form-context';
import { getFieldErrorMessage } from '@/utils/form-errors';

export function MarkdownField({
  label,
  className,
  disabled,
  required = true,
  id,
  ...props
}: Omit<
  ComponentProps<typeof Textarea>,
  'value' | 'defaultValue' | 'onChange'
> & {
  label: string;
}) {
  const { t } = useLingui();
  const field = useFieldContext<string | null>();
  const error = getFieldErrorMessage(field);
  const [preview, setPreview] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const fieldId = id ?? `${field.form.formId}-${field.name}`;
  const value = field.state.value ?? '';

  useHotkey(
    'Mod+Enter',
    (event) => {
      if (event.isComposing) return;
      event.preventDefault();
      root.current?.closest('form')?.requestSubmit();
    },
    {
      target: root,
      enabled: !disabled,
      ignoreInputs: false,
      requireReset: true,
      preventDefault: false,
    }
  );

  return (
    <div
      ref={root}
      className='grid min-w-0 gap-2'
      onKeyDown={(event) => {
        if (
          !((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's')
        )
          event.stopPropagation();
      }}>
      <div className='flex items-center justify-between gap-2'>
        <Label
          id={`${fieldId}-label`}
          htmlFor={fieldId}
          className={cn(
            'gap-1 text-sm leading-none font-medium',
            error && 'text-destructive'
          )}>
          {label}
          {required && <span className='text-destructive'>*</span>}
        </Label>
        <Button
          type='button'
          variant='ghost'
          size='sm'
          className='h-6 px-2 text-xs'
          aria-pressed={preview}
          aria-controls={preview ? `${fieldId}-preview` : fieldId}
          disabled={disabled}
          onClick={() => setPreview((value) => !value)}>
          {preview ? t`Edit` : t`Preview`}
        </Button>
      </div>
      {preview && (
        <NoteMarkdown
          id={`${fieldId}-preview`}
          noteId={fieldId}
          source={value}
          tabIndex={0}
          aria-labelledby={`${fieldId}-label`}
          aria-describedby={error ? `${fieldId}-error` : undefined}
          className={cn(
            'max-h-[45dvh] min-h-24 overflow-auto rounded-md border border-input px-3 py-2 text-sm',
            className
          )}
        />
      )}
      <Textarea
        {...props}
        id={fieldId}
        name={field.name}
        required={required}
        disabled={disabled}
        hidden={preview}
        readOnly={preview || props.readOnly}
        value={value}
        onChange={(event) => field.handleChange(event.target.value)}
        onBlur={field.handleBlur}
        aria-invalid={!!error}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        className={cn(
          'min-h-24 resize-none',
          error && 'border-destructive focus-visible:ring-destructive',
          className
        )}
      />
      <p className='text-xs text-muted-foreground'>{t`Ctrl/Cmd+Enter to save`}</p>
      {error && (
        <p
          id={`${fieldId}-error`}
          className='text-sm font-medium text-destructive'>
          {error}
        </p>
      )}
    </div>
  );
}
