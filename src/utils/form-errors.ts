import type { StandardSchemaV1Issue } from '@tanstack/react-form';

type FieldWithErrors = {
  name: string;
  state: {
    meta: {
      errors: unknown[];
    };
  };
  form: {
    state: {
      errors: unknown[];
    };
  };
};

export function getFieldErrorMessage(field: FieldWithErrors) {
  const fieldError = field.state.meta.errors[0] as
    | StandardSchemaV1Issue
    | undefined;
  const formErrors = field.form.state.errors[0];
  const formError =
    formErrors && typeof formErrors === 'object'
      ? ((formErrors as Record<string, unknown[] | undefined>)[
          field.name
        ]?.[0] as StandardSchemaV1Issue | undefined)
      : undefined;

  return fieldError?.message || formError?.message;
}
