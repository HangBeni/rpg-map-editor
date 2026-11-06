import type { AnyFormApi } from '@tanstack/react-form';
import { useEffect } from 'react';

export function useFormLocaleValidation(
  form: Pick<AnyFormApi, 'state' | 'validate'>,
  locale: string
) {
  const submissionAttempts = form.state.submissionAttempts;
  useEffect(() => {
    // Cached validation messages need revalidation after a locale change.
    if (submissionAttempts) void form.validate('submit');
  }, [form, form.validate, locale, submissionAttempts]);
}
