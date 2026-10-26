import { useLingui } from '@lingui/react/macro';

import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';

import { MapTokenStackRow } from './map-token-marker';

export function MapTokenStackPopover({
  canEditToken,
  canRemove,
  moveOnly = false,
  canWrite,
  onRemoveToken,
  onSelectToken,
  onViewToken,
  selectedTokenId,
  selectedTokenIds,
  tokens,
}: {
  canEditToken: (token: PlacedToken) => boolean;
  canRemove: boolean;
  moveOnly?: boolean;
  canWrite: boolean;
  onRemoveToken: (tokenId: string) => void;
  onSelectToken: (tokenId: string, append?: boolean) => void;
  onViewToken: (tokenId: string) => void;
  selectedTokenId: string | null;
  selectedTokenIds?: ReadonlySet<string>;
  tokens: PlacedToken[];
}) {
  const { t } = useLingui();
  const stackHeight = Math.min(tokens.length * 45, 240);

  if (tokens.length <= 1) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          aria-label={t`${tokens.length} tokens on this cell`}
          className='size-9 border-border text-sm'
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
          title={t`${tokens.length} tokens on this cell`}
          type='button'
          variant='outline'>
          +{tokens.length}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='center'
        className='w-72 p-1'
        collisionPadding={12}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
        side='right'
        sideOffset={8}>
        <div className='flex h-8 items-center justify-between border-b border-border px-2 text-[10px] font-semibold text-muted-foreground uppercase'>
          <span>{t`Tokens`}</span>
          <span>{tokens.length}</span>
        </div>
        <ScrollArea className='w-full' style={{ height: stackHeight }}>
          <div className='py-1'>
            {tokens.map((token) => (
              <MapTokenStackRow
                canEditToken={canEditToken}
                canRemove={canRemove}
                moveOnly={moveOnly}
                canWrite={canWrite}
                key={token.id}
                onRemove={() => onRemoveToken(token.id)}
                onSelect={(append) => onSelectToken(token.id, append)}
                onView={() => onViewToken(token.id)}
                selected={
                  selectedTokenIds?.has(token.id) ??
                  selectedTokenId === token.id
                }
                token={token}
              />
            ))}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
