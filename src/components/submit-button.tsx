import type { ComponentProps } from 'react';

import { Button } from '@/components/ui/button';
import { useFormContext } from '@/utils/form-context';

export function SubmitButton({
  disabled,
  loading,
  ...props
}: ComponentProps<typeof Button>) {
  const form = useFormContext();
  return (
    <form.Subscribe selector={(state) => state.isSubmitting}>
      {(isSubmitting) => (
        <Button
          {...props}
          type='submit'
          disabled={disabled || isSubmitting}
          loading={loading || isSubmitting}>
          {props.children}
        </Button>
      )}
    </form.Subscribe>
  );
}
