import { useLingui } from '@lingui/react/macro';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import type { TokenTemplateType } from '@/db/schemas/token-template/validation';
import { getTypeOption, typeOptions } from '@/utils/token-template';

export function TypeSelect({
  onChange,
  type,
}: {
  onChange: (type: TokenTemplateType) => void;
  type: TokenTemplateType;
}) {
  const selected = getTypeOption(type);
  const SelectedIcon = selected.icon;

  return (
    <Select
      onValueChange={(value) => onChange(value as TokenTemplateType)}
      value={type}>
      <SelectTrigger
        data-token-type={type}
        className='w-full justify-between text-left'>
        <span className='flex min-w-0 items-center gap-3'>
          <SelectedIcon className='size-4 shrink-0' />
          <span className='min-w-0'>
            <span className='block truncate text-sm font-medium'>
              <TokenTypeLabel type={type} />
            </span>
          </span>
        </span>
      </SelectTrigger>
      <SelectContent>
        {typeOptions.map((option) => {
          const OptionIcon = option.icon;
          return (
            <SelectItem
              key={option.value}
              value={option.value}
              data-token-type={option.value}>
              <span className='flex items-center gap-3'>
                <OptionIcon className='size-4' />
                <span>
                  <span className='block font-medium'>
                    <TokenTypeLabel type={option.value} />
                  </span>
                  <span className='block text-xs text-muted-foreground'>
                    <TokenTypeDescription type={option.value} />
                  </span>
                </span>
              </span>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}

function TokenTypeLabel({ type }: { type: TokenTemplateType }) {
  const { t } = useLingui();

  switch (type) {
    case 'character':
      return t`Character`;
    case 'monster':
      return t`Monster`;
    case 'neutral':
      return t`Neutral`;
    case 'npc':
      return t`NPC`;
  }
}

function TokenTypeDescription({ type }: { type: TokenTemplateType }) {
  const { t } = useLingui();

  switch (type) {
    case 'character':
      return t`Player controlled heroes`;
    case 'monster':
      return t`Hostile creatures`;
    case 'neutral':
      return t`Objects, hazards, and ambience`;
    case 'npc':
      return t`Non-player characters`;
  }
}
