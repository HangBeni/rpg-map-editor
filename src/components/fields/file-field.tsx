import { useLingui } from '@lingui/react/macro';
import { Trash } from 'lucide-react';
import { useContext } from 'react';
import { toast } from 'sonner';

import Dropzone from '@/components/dropzone';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/utils';
import { fieldContext } from '@/utils/form-context';
import type { useFieldContext } from '@/utils/form-context';
import { getFieldErrorMessage } from '@/utils/form-errors';

import { FieldLayout } from './field-layout';

interface FileFieldProps {
  label?: string;
  allowed?: string[];
  className?: string;
  compact?: boolean;
  disabled?: boolean;
  optional?: boolean;
  multiple?: boolean;
  value?: File[];
  onChange?: (files: File[]) => void;
}

export function FileField(props: FileFieldProps) {
  const { t } = useLingui();
  const field = useContext(fieldContext) as ReturnType<
    typeof useFieldContext<File[] | null>
  > | null;
  const value = props.value ?? field?.state.value ?? [];
  const setValue = (files: File[]) => {
    if (props.onChange) props.onChange(files);
    else field?.handleChange(files);
  };
  const error = field ? getFieldErrorMessage(field) : undefined;

  return (
    <FieldLayout
      label={props.label}
      required={!props.optional}
      error={error}
      className={props.className}
    >
      <Dropzone
        className='w-full min-w-0'
        compact={props.compact}
        disabled={props.disabled}
        allowed={props.allowed}
        handleOnDrop={(acceptedFiles) => {
          if (!acceptedFiles) {
            toast.error(
              t`This file type is not allowed. Please select a valid file.`
            );
            return;
          }
          const accepted = Array.from(acceptedFiles);
          if (!accepted.length) return;
          setValue(props.multiple ? [...value, ...accepted] : [accepted[0]!]);
        }}
        multiple={props.multiple ?? false}
      />
      {!props.compact && (
        <ScrollArea
          className={cn(value.length > 0 && 'max-h-64 rounded-md border')}>
          <div className='flex flex-col gap-3 p-2'>
            {value.map((file, idx) => (
              <div
                key={`${file.name}-${idx}`}
                className='grid gap-2 border-b pb-3 last:border-b-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center'>
                <div className='flex h-10 items-center overflow-hidden rounded-md border bg-background px-2 text-base ring-offset-background md:text-sm'>
                  <span className='block w-full truncate'>{file.name}</span>
                </div>
                <Button
                  type='button'
                  variant='destructive'
                  className='w-full sm:w-auto'
                  onClick={() => setValue(value.filter((f) => f !== file))}>
                  <Trash />
                  {t`Delete`}
                </Button>
              </div>
            ))}
          </div>
        </ScrollArea>
      )}
    </FieldLayout>
  );
}
