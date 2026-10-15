import { useLingui } from '@lingui/react/macro';

import { Input } from '@/components/ui/input';
import { cn } from '@/utils';

export function HeightInput({
  height,
  label,
  onChange,
}: {
  height: number | null;
  label: string;
  onChange: (height: number | null) => void;
}) {
  const { t } = useLingui();
  return (
    <Input
      key={height}
      aria-label={label}
      className={cn(
        'h-8 w-28 text-xs tabular-nums',
        height === null &&
          'border-amber-500/70 placeholder:text-amber-700 dark:placeholder:text-amber-400'
      )}
      type='number'
      min='0.001'
      max='10000'
      step='any'
      placeholder={t`Set height`}
      title={t`Enter or blur to apply.`}
      defaultValue={height === null ? '' : height / 10}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        }
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's')
          event.currentTarget.blur();
      }}
      onBlur={(event) => {
        if (!event.target.validity.valid) return;
        const next =
          event.target.value === '' ? null : event.target.valueAsNumber * 10;
        if (next !== height) onChange(next);
      }}
    />
  );
}
