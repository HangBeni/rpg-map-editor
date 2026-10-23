---
name: tanstack-form
description: How to build forms in this repo with TanStack Form v1, useAppForm, withForm, useTypedAppFormContext, the reusable field components in src/components/fields, listeners, and the form + tRPC pattern. Load when creating or modifying forms, form fields, or form validation.
---

# TanStack Form (v1) in this repo

This repo uses `@tanstack/react-form` **v1** (1.33.x). This skill documents the repo's form architecture and conventions. For the generic v1 API (validation timing, array fields, form state), see the official docs: https://tanstack.com/form/latest/docs/framework/react/guides/basic-concepts (the sidebar of that page links the other guides). When you are not sure how to express some logic in a TanStack Form way (derived values, dependent fields, async validation, reset behavior, ...), check those guides first for the established pattern instead of inventing your own.

**v1 only.** v1 ships no official agent skill; the official skills only exist in the `2.0.0-alpha` packages and target the v2 API. If the repo is upgraded to v2, replace this skill with the official one and revise these guidelines.

## The building blocks

- `src/utils/form.ts` — the `createFormHook` setup. Exports `useAppForm`, `withForm`, and `useTypedAppFormContext`, and registers all field components plus `SubmitButton`.
- `src/utils/form-context.ts` — `fieldContext`/`useFieldContext` and `formContext`/`useFormContext` (from `createFormHookContexts`).
- `src/components/fields/*` — the reusable field components (TextField, DateField, DateTimeField, MonthField, YearField, TimeField, NumberField, SelectField, ComboboxField, MultiSelectField, PasswordField, PhoneNumberField, CheckboxField, TextareaField, FileField, AttachmentField, AutocompleteField).

## Rules

1. **Prefer the reusable fields.** Always render fields through `form.AppField` + the components in `src/components/fields`. Never inline ad-hoc `<Input>`/`<Select>`/... with manual field wiring in a dialog or page. If the field type you need doesn't exist, add it to `src/components/fields` and register it in `src/utils/form.ts` (see "Adding a new field type").

2. **Side effects go in listeners, not `useEffect`.** React to form state changes with field-level listeners (the `listeners` prop on `form.AppField`) or form-level listeners (the `listeners` option on `useAppForm`). `useEffect` in a form component re-runs on unrelated re-renders and races with form state updates. Example (regenerate `days` when the month changes):

   ```tsx
   const prevMonthRef = useRef(defaultValues.month);

   <form.AppField
     name='month'
     listeners={{
       onChange: ({ value }) => {
         if (value === prevMonthRef.current) return;
         prevMonthRef.current = value;
         if (!/^\d{4}-\d{2}/.test(value)) return;
         form.setFieldValue(
           'days',
           createDefaultDays(
             Number(value.slice(0, 4)),
             Number(value.slice(5, 7)) - 1
           )
         );
       },
     }}>
     {({ MonthField }) => <MonthField label={t`Month`} />}
   </form.AppField>;
   ```

3. **Derive state with `form.Subscribe` / `form.subscribe`, not `useState` + `useEffect`.** When you need to render or react based on form state, use `<form.Subscribe selector={...}>` or `form.subscribe(selector, callback)` directly. Never mirror form state into an extra `useState` and sync it with `useEffect` — that adds a re-render lag, races with form updates, and is exactly the kind of derived state the form API already handles.

4. **Submit with `mutateAsync` + try/catch, not `mutate` + `onError`.** In the form's `onSubmit`, always `await mutation.mutateAsync(value)` inside a `try`/`catch` and handle the error in the `catch` — don't fire `mutate` and handle failures in the mutation's `onError`: `mutate` returns no promise, so the form's `onSubmit` resolves immediately and the submit button has no loading state at all. `mutateAsync` is what gives the form (and thus the submit button) a pending state until the mutation settles. Only when there is **no form** does `mutate` + `onError` make sense.

5. **Reusable form composition: `withForm` + `useTypedAppFormContext`.** When a form (or a fragment of one) is used in more than one place, don't duplicate the JSX — build a reusable component:

   ```tsx
   export const MyEditor = withForm({
     // Type-only: must match what the owner passes to useAppForm.
     defaultValues: createDefaultValues(),
     validators: { onSubmit: mySchema },
     props: { disabled: false }, // defaults for the extra props
     render: ({ form, disabled }) => (
       // ...form.Subscribe / form.AppField tree...
     ),
   });

   // Owner:
   const form = useAppForm({
     defaultValues,
     validators: { onSubmit: mySchema },
     onSubmit,
   });

   <MyEditor form={form} disabled={...} />
   ```

   - `withForm({ defaultValues, validators, props, render })` returns a component that receives `form` (and the `props` values, overridable by the caller) as JSX props. `defaultValues`/`validators` are **type-only** — at runtime only `render` and `props` are used.
   - `useTypedAppFormContext(options)` works the same way: the argument is type-only (it pins the form's generics), and at runtime it reads the form from the `form.AppForm` context. Wrap it in a small hook (`function useMyForm() { return useTypedAppFormContext({...}) }`) so children of the reusable component can access the typed form without prop drilling.

## Anatomy of a form

A form is usually built from five pieces:

1. A zod schema in `src/db/schemas/*/validation.ts`, shared between the tRPC procedure and the form.
2. A type derived from the schema: `type Thing = z.infer<typeof thingSchema>`.
3. A default values factory in the same validation file: `createDefaultThing(opts?: Partial<Thing>): Thing` (spreads `opts` last, so callers can override individual fields).
4. A `useMutation` for the tRPC procedure.
5. `useAppForm` wiring them together:

```tsx
const updateThing = useMutation(trpc.thing.update.mutationOptions());

const form = useAppForm({
  defaultValues: createDefaultThing(),
  validators: { onSubmit: thingSchema },
  onSubmit: async ({ value }) => {
    try {
      await updateThing.mutateAsync(value);
      // toast, invalidate queries, close dialog, form.reset()
    } catch (error) {
      // toast the error
    }
  },
});

return (
  <form
    onSubmit={(e) => {
      e.preventDefault();
      form.handleSubmit();
    }}>
    <form.AppForm>
      <form.AppField name='email'>
        {({ TextField }) => <TextField label={t`Email`} />}
      </form.AppField>
      <form.SubmitButton>{t`Save`}</form.SubmitButton>
    </form.AppForm>
  </form>
);
```

- `form.AppForm` provides the form via context — required for `useTypedAppFormContext` and for field components that use `useFieldContext`.
- `form.AppField` provides the field via context and passes the registered field components to the render prop.
- Validation schemas live in `src/db/schemas/*/validation.ts` (zod) and are shared between the tRPC procedure and the form via `validators: { onSubmit: schema }`.
- Fine-grained reactivity: `form.Subscribe` with a selector, e.g. `<form.Subscribe selector={(s) => s.values.days}>`.
- `form.state.isDefaultValue` tells you whether anything changed; `form.reset()` restores the defaults.

### Keeping errors visible after a failed submit

With the plain `validators: { onSubmit: schema }`, once the user edits a field after a failed submission, all remaining errors are wiped from the error map (the form does not re-validate on change). If you want the errors to persist and disappear one by one as they are fixed (useful for multi-step wizards), use `validationLogic: revalidateLogic()` with `validators: { onDynamic: schema }`:

```tsx
import { revalidateLogic } from '@tanstack/react-form';

const form = useAppForm({
  defaultValues: createDefaultThing(),
  // Workaround, see: https://github.com/TanStack/form/discussions/1629
  validationLogic: revalidateLogic(),
  validators: { onDynamic: thingSchema },
  onSubmit: ...,
});
```

`revalidateLogic()` validates on `submit` before the first submission and on `change` after it, so after a failed submit the form re-validates on every change and the remaining errors stay visible until they are fixed.

## Nested objects and arrays

Field names use path syntax: `address.city` for nested objects, `hyperlinks[0].label` for array items. Nested `form.AppField`s compose these paths, each resolving against the form's values.

For an array field, the `form.AppField` render prop receives the field itself (in addition to the components object). Map over `field.state.value` and render one row per item with indexed paths:

```tsx
<form.AppField name='hyperlinks'>
  {(field) => {
    const fieldError = field.state.meta.errors[0];
    const formError = field.form.state.errors[0]?.[field.name]?.[0];
    const error = fieldError?.message || formError?.message;
    return (
      <div className='flex flex-col gap-3'>
        {field.state.value.map((h, i) => (
          <div key={h.id} className='flex items-start gap-2'>
            <form.AppField name={`hyperlinks[${i}].label`}>
              {({ TextField }) => <TextField placeholder={t`e.g. Instagram`} />}
            </form.AppField>
            <form.AppField name={`hyperlinks[${i}].url`}>
              {({ TextField }) => (
                <TextField placeholder={t`https://example.com`} />
              )}
            </form.AppField>
            <Button
              type='button'
              variant='ghost'
              size='icon'
              onClick={() => form.removeFieldValue('hyperlinks', i)}
              aria-label={t`Remove hyperlink`}>
              <Trash2 className='size-4' aria-hidden />
            </Button>
          </div>
        ))}
        {error && (
          <p className='text-sm font-medium text-destructive'>{error}</p>
        )}
        <Button
          type='button'
          variant='outline'
          size='sm'
          onClick={() => field.pushValue(createDefaultHyperlink())}>
          <Plus className='size-4' aria-hidden />
          {t`Add hyperlink`}
        </Button>
      </div>
    );
  }}
</form.AppField>
```

- Add a row: `field.pushValue(createDefaultX())` (the default factory from the validation file).
- Remove a row: `form.removeFieldValue('hyperlinks', index)`.
- When a change needs to reshape the whole object instead of one field (e.g. adding or removing properties), read the current value with `form.getFieldValue(...)` and write the rebuilt object back with `form.setFieldValue(...)` — do it in a `listeners.onChange`.
- Key rows by a stable id on the item, not the index.
- Array field errors: list-level errors have no default display, because errors are only shown on the individual fields by default. Read the field/form error (see "Field component conventions") and render it yourself, e.g. above the add button (as in the example).

### Derived UI with `form.Subscribe`

Render derived UI (live previews, dependent widgets, error summaries) with `<form.Subscribe selector={...}>` and a selector that returns exactly the values you need — a single value, or an object of values (shallow-compared, so keep it minimal):

```tsx
<form.Subscribe selector={(s) => ({ address: s.values.address, city: s.values.city })}>
  {({ address, city }) => (address && city ? <MapEmbed ... /> : null)}
</form.Subscribe>

// Error summary (e.g. before a final submit step):
<form.Subscribe selector={(s) => s.errors}>
  {(errors) => (errors.length > 0 ? <p>...</p> : null)}
</form.Subscribe>
```

## Field component conventions

- Get the field from `useFieldContext<T>()` (`@/utils/form-context`) — never from props. `T` must match the zod schema type exactly.
- Label: `gap-1 text-sm leading-none font-medium`, plus `text-destructive` when there's an error; required fields get a `*` (`!optional && <span className='text-destructive'>*</span>`).
- Errors: read `field.state.meta.errors[0]` (field-level) and `field.form.state.errors[0]?.[field.name]?.[0]` (form-level); show the first as `<p className='text-sm font-medium text-destructive'>`.
- Input error styling: `border-destructive placeholder:text-destructive/70 focus-visible:ring-destructive`.
- Masked inputs (`use-mask-input`) are uncontrolled: use `defaultValue` + `key={displayValue}` to remount when the external value changes, and push the value into the field in `onBlur`.
- Enter key: blur the input, `field.validate('submit')`, `field.form.handleSubmit()`.
- All user-facing text (labels, placeholders) goes through the Lingui `t` macro. After adding strings, run `bun i18n:generate` and fill in the translations.

## React Compiler

This repo runs the React Compiler. Do not add `useMemo` / `useCallback` / `memo` in form or field components.

## Adding a new field type

1. Create `src/components/fields/<name>-field.tsx` following the conventions above (copy the closest existing field).
2. Register it in the `fieldComponents` of `src/utils/form.ts`.
3. Add any new user-facing strings, run `bun i18n:generate`, translate.
4. Use it as `<form.AppField name='...'>{({ NameField }) => ...}</form.AppField>`.
