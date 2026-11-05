import { useLingui } from '@lingui/react/macro';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { Search, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';

import { AssetUploadDialog } from '@/components/settings/assets/asset-upload-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { UploadFolder } from '@/server/upload-asset';
import { cn } from '@/utils';
import type { AssetCategory } from '@/utils/asset-category';

const FOLDER_TO_CATEGORY: Record<UploadFolder, AssetCategory> = {
  tiles: 'tile',
  tokens: 'token',
  backgrounds: 'background',
  models: 'model',
  audio: 'audio',
  gmHelpers: 'gmHelper',
};

const IMAGE_FOLDERS: UploadFolder[] = ['tiles', 'tokens', 'backgrounds'];

export function AssetPickerDialog({
  open,
  onOpenChange,
  folder,
  title,
  onSelect,
  excludeIds,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folder: UploadFolder;
  title?: string;
  onSelect: (asset: { id: string; url: string; name: string | null }) => void;
  excludeIds?: Set<string>;
}) {
  const { t } = useLingui();
  const { trpc } = useRouteContext({ from: '/_protected' });
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);

  const category = FOLDER_TO_CATEGORY[folder];
  const isImage = IMAGE_FOLDERS.includes(folder);

  const inventory = useQuery(trpc.asset.inventory.queryOptions());
  const items = useMemo(() => {
    const all = inventory.data ?? [];
    let filtered = all.filter((item) => item.category.includes(category));
    if (excludeIds?.size) {
      filtered = filtered.filter((item) => !excludeIds.has(item.id));
    }
    if (!search.trim()) return filtered;
    const q = search.trim().toLowerCase();
    return filtered.filter((item) =>
      (item.name ?? '').toLowerCase().includes(q)
    );
  }, [inventory.data, category, search, excludeIds]);

  const handleConfirm = () => {
    if (!selectedId) return;
    const item = items.find((i) => i.id === selectedId);
    if (item) {
      onSelect({ id: item.id, url: item.previewUrl ?? '', name: item.name });
      onOpenChange(false);
    }
  };

  const handleUploaded = () => {
    void queryClient.invalidateQueries({
      queryKey: trpc.asset.inventory.queryKey(),
    });
    setUploadOpen(false);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className='sm:max-w-160'>
          <DialogHeader>
            <DialogTitle>{title ?? t`Choose an asset`}</DialogTitle>
            <DialogDescription>
              {t`Select an asset from your library`}
            </DialogDescription>
          </DialogHeader>
          <div className='flex flex-col gap-4'>
            <div className='relative'>
              <Search className='absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground' />
              <Input
                className='pl-9'
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t`Search...`}
              />
            </div>
            <div className='max-h-96 overflow-y-auto'>
              {items.length === 0 ? (
                <p className='py-8 text-center text-sm text-muted-foreground'>
                  {t`No assets found`}
                </p>
              ) : isImage ? (
                <div
                  className='grid gap-1'
                  style={{
                    gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
                  }}>
                  {items.map((item) => (
                    <button
                      key={item.id}
                      type='button'
                      onClick={() => setSelectedId(item.id)}
                      className={cn(
                        'relative aspect-square overflow-hidden rounded-md border',
                        selectedId === item.id
                          ? 'border-primary ring-2 ring-primary'
                          : 'border-border'
                      )}
                      style={{
                        backgroundImage:
                          'linear-gradient(45deg, #e5e5e5 25%, transparent 25%), linear-gradient(-45deg, #e5e5e5 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e5e5 75%), linear-gradient(-45deg, transparent 75%, #e5e5e5 75%)',
                        backgroundSize: '8px 8px',
                        backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0',
                      }}>
                      {item.previewUrl && (
                        <img
                          src={item.previewUrl}
                          alt={item.name ?? ''}
                          className='h-full w-full object-cover'
                        />
                      )}
                      {item.name && (
                        <span className='absolute right-0 bottom-0 left-0 truncate bg-black/60 px-1 py-0.5 text-[10px] text-white'>
                          {item.name}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                <div className='flex flex-col gap-1'>
                  {items.map((item) => (
                    <button
                      key={item.id}
                      type='button'
                      onClick={() => setSelectedId(item.id)}
                      className={cn(
                        'flex items-center gap-3 rounded-md border p-3 text-left',
                        selectedId === item.id
                          ? 'border-primary ring-2 ring-primary'
                          : 'border-border'
                      )}>
                      <div className='min-w-0 flex-1'>
                        <p className='truncate text-sm font-medium'>
                          {item.name ?? item.id.slice(0, 8)}
                        </p>
                        <p className='text-xs text-muted-foreground'>
                          {item.mimeType}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <DialogFooter className='gap-2'>
            <Button variant='outline' onClick={() => setUploadOpen(true)}>
              <Upload className='size-4' />
              {t`Upload`}
            </Button>
            <Button onClick={handleConfirm} disabled={!selectedId}>
              {t`Select`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AssetUploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        defaultFolder={folder}
        allowedFolders={[folder]}
        onUploaded={handleUploaded}
      />
    </>
  );
}
