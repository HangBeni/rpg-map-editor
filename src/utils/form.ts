import { useLingui } from '@lingui/react/macro';
import { createFormHook } from '@tanstack/react-form';

import { AppForm } from '@/components/app-form';
import { CheckboxField } from '@/components/fields/checkbox-field';
import { ComboboxField } from '@/components/fields/combobox-field';
import { DateField } from '@/components/fields/date-field';
import { FileField } from '@/components/fields/file-field';
import { MarkdownField } from '@/components/fields/markdown-field';
import { MultiSelectField } from '@/components/fields/multi-select-field';
import { NumberField } from '@/components/fields/number-field';
import { PasswordField } from '@/components/fields/password-field';
import { QuantityStepperField } from '@/components/fields/quantity-stepper-field';
import { SelectField } from '@/components/fields/select-field';
import { TextField } from '@/components/fields/text-field';
import { TextareaField } from '@/components/fields/textarea-field';
import { SubmitButton } from '@/components/submit-button';
import { useFormLocaleValidation } from '@/hooks/use-form-locale-validation';
import { fieldContext, formContext } from '@/utils/form-context';

const { useAppForm: useBaseAppForm, withForm } = createFormHook({
  fieldComponents: {
    TextField,
    PasswordField,
    CheckboxField,
    ComboboxField,
    DateField,
    FileField,
    MultiSelectField,
    NumberField,
    QuantityStepperField,
    SelectField,
    TextareaField,
    MarkdownField,
  },
  formComponents: {
    Form: AppForm,
    SubmitButton,
  },
  fieldContext,
  formContext,
});

type UseAppForm = typeof useBaseAppForm;

// Re-validates a form's cached messages after a locale change, baked in so
// every form gets it without each component wiring it up on its own.
export const useAppForm: UseAppForm = (props) => {
  const form = useBaseAppForm(props);
  const { i18n } = useLingui();
  useFormLocaleValidation(form, i18n.locale);
  return form;
};

export { withForm };
