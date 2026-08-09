import type { ComponentProps } from 'react';

import { Button } from '@/components/ui/button';
import { useFormContext } from '@/utils/form-context';

export function SubmitButton(props: ComponentProps<typeof Button>) {
  const form = useFormContext();
  return (
    <form.Subscribe selector={(state) => state.isSubmitting}>
      {(isSubmitting) => (
        <Button type='submit' loading={isSubmitting} {...props}>
          {props.children}
        </Button>
      )}
    </form.Subscribe>
  );
}
