import { useLingui } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

/**
 * Lets the GM note form load the body of a previously uploaded text asset
 * (Settings → Assets → GM helpers) instead of retyping it.
 */
export function GmHelperTextPicker({
  open,
  onOpenChange,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (text: string) => void;
}) {
  const { t } = useLingui();
  const { trpc, trpcClient } = useRouteContext({ from: '/_protected' });
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const inventory = useQuery({
    ...trpc.asset.inventory.queryOptions(),
    enabled: open,
  });
  const textItems = (inventory.data ?? []).filter((i) => i.type === 'text');

  const handlePick = async (id: string) => {
    setLoadingId(id);
    try {
      const text = await trpcClient.asset.getTextContent.query({ id });
      if (text.length > 50000) {
        toast.error(t`That note is too long (max 50,000 characters).`);
        return;
      }
      onSelect(text);
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t`Could not load that note.`
      );
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-106.25'>
        <DialogHeader>
          <DialogTitle>{t`Use a saved note`}</DialogTitle>
        </DialogHeader>
        {inventory.isLoading ? (
          <p className='py-4 text-center text-sm text-muted-foreground'>
            {t`Loading…`}
          </p>
        ) : textItems.length === 0 ? (
          <p className='py-4 text-center text-sm text-muted-foreground'>
            {t`No saved notes yet. Upload one from Settings → Assets → GM helpers.`}
          </p>
        ) : (
          <div className='max-h-80 overflow-y-auto'>
            {textItems.map((item) => (
              <Button
                key={item.id}
                variant='ghost'
                className='w-full justify-start'
                disabled={loadingId !== null}
                onClick={() => void handlePick(item.id)}>
                <span className='truncate'>
                  {item.name ?? item.id.slice(0, 8)}
                </span>
              </Button>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
