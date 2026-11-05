import { useLingui } from '@lingui/react/macro';
import { useRouteContext } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Loader } from '@/components/ui/loader';
import type { InventoryItem } from '@/trpc/routers/asset';

function TextPreview({ itemId }: { itemId: string }) {
  const { t } = useLingui();
  const { trpcClient } = useRouteContext({ from: '/_protected' });
  const [text, setText] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    trpcClient.asset
      .getTextContent.query({ id: itemId })
      .then((content) => {
        if (!cancelled) setText(content);
      })
      .catch((err) => {
        if (!cancelled)
          setError(
            err instanceof Error ? err.message : t`Could not load the text`
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [itemId, trpcClient, t]);

  if (loading) return <Loader />;
  if (error) return <p className='text-sm text-destructive'>{error}</p>;
  return (
    <pre className='w-full whitespace-pre-wrap break-words text-sm text-foreground'>
      {text}
    </pre>
  );
}

export function AssetHelperPreviewDialog({
  item,
  onClose,
}: {
  item: InventoryItem | null;
  onClose: () => void;
}) {
  const { t } = useLingui();

  if (!item) return null;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}>
      <DialogContent className='sm:max-w-112.5'>
        <DialogHeader>
          <DialogTitle className='wrap-break-word'>
            {item.name ?? item.id.slice(0, 8)}
          </DialogTitle>
          <DialogDescription>{t`Preview`}</DialogDescription>
        </DialogHeader>
        <div className='flex max-h-[70vh] min-h-24 items-center justify-center overflow-auto'>
          {item.type === 'image' &&
            (item.previewUrl ? (
              <img
                src={item.previewUrl}
                alt={item.name ?? ''}
                className='max-h-[60vh] w-auto object-contain'
              />
            ) : (
              <p className='text-sm text-muted-foreground'>
                {t`No preview available`}
              </p>
            ))}
          {item.type === 'audio' &&
            (item.previewUrl ? (
              <audio src={item.previewUrl} controls className='w-full' />
            ) : (
              <p className='text-sm text-muted-foreground'>
                {t`No audio available`}
              </p>
            ))}
          {item.type === 'text' && (
            <TextPreview key={item.id} itemId={item.id} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
