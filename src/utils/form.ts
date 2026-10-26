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
import { fieldContext, formContext } from '@/utils/form-context';

export const { useAppForm, withForm } = createFormHook({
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
