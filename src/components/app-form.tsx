import type { AnyFormApi } from '@tanstack/react-form';
import { useHotkey } from '@tanstack/react-hotkeys';
import type { ComponentProps } from 'react';

import { formContext } from '@/utils/form-context';

export function AppForm({
  form,
  submitDisabled = false,
  onFocusCapture,
  ...props
}: Omit<ComponentProps<'form'>, 'onSubmit' | 'action'> & {
  form: AnyFormApi;
  submitDisabled?: boolean;
}) {
  return (
    <formContext.Provider value={form}>
      <form
        {...props}
        data-app-form={form.formId}
        onFocusCapture={(event) => {
          document
            .querySelector('form[data-app-form-active]')
            ?.removeAttribute('data-app-form-active');
          event.currentTarget.setAttribute('data-app-form-active', '');
          // React focus events also reach this form from portalled field pickers.
          if (event.target instanceof HTMLElement)
            event.target.setAttribute('data-app-form-owner', form.formId);
          onFocusCapture?.(event);
        }}
        onSubmit={async (event) => {
          event.preventDefault();
          event.stopPropagation();
          if (!submitDisabled && !form.state.isSubmitting)
            await form.handleSubmit();
        }}
      />
    </formContext.Provider>
  );
}

export function FormSaveHotkey() {
  useHotkey(
    'Mod+S',
    (event) => {
      const visible = (element: HTMLElement) =>
        !!element.getClientRects().length &&
        !element.closest('[hidden], [inert], [data-state="closed"]');
      const dialog = Array.from(
        document.querySelectorAll<HTMLElement>(
          '[role="dialog"]:not([data-slot="popover-content"]), [role="alertdialog"]'
        )
      )
        .filter(visible)
        .at(-1);
      const forms = Array.from(
        (dialog ?? document).querySelectorAll<HTMLFormElement>(
          'form[data-app-form]'
        )
      ).filter(visible);
      const active = document.activeElement;
      const focused =
        active?.closest<HTMLFormElement>('form[data-app-form]') ??
        forms.find(
          (candidate) =>
            candidate.dataset.appForm ===
            active?.getAttribute('data-app-form-owner')
        );
      if (active?.closest('[data-slot="popover-content"]') && !focused) return;
      const form =
        focused && forms.includes(focused)
          ? focused
          : (forms.find((candidate) =>
              candidate.hasAttribute('data-app-form-active')
            ) ?? (forms.length === 1 ? forms[0] : undefined));
      const submitter = form?.querySelector<
        HTMLButtonElement | HTMLInputElement
      >('button[type="submit"], input[type="submit"]');
      if (!form) return;
      event.preventDefault();
      event.stopPropagation();
      if (submitter && !submitter.matches(':disabled'))
        form.requestSubmit(submitter);
    },
    {
      requireReset: true,
      ignoreInputs: false,
      preventDefault: false,
      stopPropagation: false,
    }
  );
  return null;
}
