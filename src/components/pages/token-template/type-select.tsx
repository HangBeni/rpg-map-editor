import { Trans } from '@lingui/react/macro';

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
      <SelectTrigger className='w-full justify-between text-left'>
        <span className='flex min-w-0 items-center gap-3'>
          <SelectedIcon className='size-4 shrink-0' />
          <span className='min-w-0'>
            <span className='block truncate font-medium text-sm'>
              <TokenTypeLabel type={type} />
            </span>
          </span>
        </span>
      </SelectTrigger>
      <SelectContent>
        {typeOptions.map((option) => {
          const OptionIcon = option.icon;
          return (
            <SelectItem key={option.value} value={option.value}>
              <span className='flex items-center gap-3'>
                <OptionIcon className='size-4' />
                <span>
                  <span className='block font-medium'>
                    <TokenTypeLabel type={option.value} />
                  </span>
                  <span className='block text-muted-foreground text-xs'>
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
  switch (type) {
    case 'character':
      return <Trans>Character</Trans>;
    case 'monster':
      return <Trans>Monster</Trans>;
    case 'neutral':
      return <Trans>Neutral</Trans>;
    case 'npc':
      return <Trans>NPC</Trans>;
  }
}

function TokenTypeDescription({ type }: { type: TokenTemplateType }) {
  switch (type) {
    case 'character':
      return <Trans>Player controlled heroes</Trans>;
    case 'monster':
      return <Trans>Hostile creatures</Trans>;
    case 'neutral':
      return <Trans>Objects, hazards, and ambience</Trans>;
    case 'npc':
      return <Trans>Non-player characters</Trans>;
  }
}
