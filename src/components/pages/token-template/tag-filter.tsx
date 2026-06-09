import { useLingui } from '@lingui/react/macro';

import { MultiSelect } from '@/components/multi-select';
import { SidebarMenuItem } from '@/components/ui/sidebar';

interface TagFilterProps {
  disabled?: boolean;
  onValueChange: (value: string[]) => void;
  options: {
    label: string;
    value: string;
  }[];
  value: string[];
}

export default function TagFilter({
  disabled,
  onValueChange,
  options,
  value,
}: TagFilterProps) {
  const { t } = useLingui();

  return (
    <SidebarMenuItem>
      <MultiSelect
        className='h-9 min-h-9 border-zinc-800 bg-zinc-900/40 text-zinc-100 hover:bg-zinc-900 hover:text-zinc-100'
        disabled={disabled}
        enableSearch
        maxCount={2}
        onValueChange={onValueChange}
        options={options}
        placeholder={t`Filter by tags`}
        value={value}
        variant='secondary'
      />
    </SidebarMenuItem>
  );
}
