import { useLingui } from '@lingui/react/macro';
import { BookOpen, Pencil, RotateCcw, RotateCw, Trash2, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import { cn } from '@/utils';
import { getPlacedTokenName } from '@/utils/token-instance';

import { MapTokenStackPopover } from './map-token-stack-popover';

export function MapTokenSelectionToolbar({
  canEditSelected,
  canEditToken,
  canRemove,
  moveOnly = false,
  canWrite,
  onEditToken,
  onRemoveToken,
  onRotateToken,
  onSelectCell,
  onSelectToken,
  onViewToken,
  selectedToken,
  selectedTokenId,
  selectedTokenIds,
  sessionToolbar,
  stackTokens,
}: {
  canEditSelected: boolean;
  canEditToken: (token: PlacedToken) => boolean;
  canRemove: boolean;
  moveOnly?: boolean;
  canWrite: boolean;
  onEditToken: (tokenId: string) => void;
  onRemoveToken: (tokenId: string) => void;
  onRotateToken: (tokenId: string, rotation: number) => void;
  onSelectCell: (cell: null) => void;
  onSelectToken: (tokenId: string, append?: boolean) => void;
  onViewToken: (tokenId: string) => void;
  selectedToken: PlacedToken;
  selectedTokenId: string | null;
  selectedTokenIds?: ReadonlySet<string>;
  sessionToolbar?: 'open' | 'closed';
  stackTokens: PlacedToken[];
}) {
  const { t } = useLingui();

  const selectionCount = selectedTokenIds?.size ?? 1;
  const multiple = selectionCount > 1;

  return (
    <div
      className={cn(
        'absolute left-1/2 z-30 flex w-max max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto overscroll-x-contain rounded-lg border border-border bg-popover p-1 shadow-lg md:max-w-[calc(100%-5rem)] md:flex-wrap md:justify-center md:gap-1 md:overflow-visible [&_button]:size-11 md:[&_button]:size-9',
        sessionToolbar === 'open' ? 'top-35' : 'top-22'
      )}
      data-token-drag-cancel-zone='true'
      data-token-selection-toolbar='true'
      aria-label={t`Selected token`}>
      <MapTokenStackPopover
        canEditToken={canEditToken}
        canRemove={canRemove}
        moveOnly={moveOnly}
        canWrite={canWrite}
        onRemoveToken={onRemoveToken}
        onSelectToken={onSelectToken}
        onViewToken={onViewToken}
        selectedTokenId={selectedTokenId}
        selectedTokenIds={selectedTokenIds}
        tokens={stackTokens}
      />
      <span className='max-w-24 truncate px-1.5 text-sm md:max-w-36 md:px-2'>
        {multiple
          ? t`${selectionCount} tokens selected`
          : getPlacedTokenName(selectedToken)}
      </span>
      {!multiple && !moveOnly && (
        <Button
          size='icon'
          variant='ghost'
          className='size-9'
          aria-label={t`View character sheet`}
          onClick={() => onViewToken(selectedToken.id)}>
          <BookOpen />
        </Button>
      )}
      {!multiple && !moveOnly && canEditSelected && (
        <>
          <Button
            size='icon'
            variant='ghost'
            className='size-9'
            aria-label={t`Edit token`}
            onClick={() => onEditToken(selectedToken.id)}>
            <Pencil />
          </Button>
          <Button
            size='icon'
            variant='ghost'
            className='size-9'
            aria-label={t`Rotate left`}
            onClick={() =>
              onRotateToken(
                selectedToken.id,
                (selectedToken.rotation + 315) % 360
              )
            }>
            <RotateCcw />
          </Button>
          <Button
            size='icon'
            variant='ghost'
            className='size-9'
            aria-label={t`Rotate right`}
            onClick={() =>
              onRotateToken(
                selectedToken.id,
                (selectedToken.rotation + 45) % 360
              )
            }>
            <RotateCw />
          </Button>
        </>
      )}
      {!multiple && canRemove && canEditSelected && (
        <Button
          size='icon'
          variant='ghost'
          className='size-9 text-destructive'
          aria-label={t`Remove token`}
          onClick={() => onRemoveToken(selectedToken.id)}>
          <Trash2 />
        </Button>
      )}
      <Button
        size='icon'
        variant='ghost'
        className='size-9'
        aria-label={t`Clear selection`}
        onClick={() => onSelectCell(null)}>
        <X />
      </Button>
    </div>
  );
}
