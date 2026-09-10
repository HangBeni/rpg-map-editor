import { useLingui } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import { uploadAsset } from '@/server/upload-asset';

/**
 * Background tab of the map editor sidebar.
 *
 * Uploads go through the `uploadAsset` server function (multipart
 * FormData straight to RustFS); the returned asset id is then linked
 * to the map with the small JSON `map.setBackground` mutation.
 */
export function MapBackgroundPanel({ map }: { map: MapWithChunks }) {
  const { t } = useLingui();
  const { queryClient, trpc } = useRouteContext({
    from: '/_protected/map/$id',
  });
  const { mutateAsync: setBackground } = useMutation(
    trpc.map.setBackground.mutationOptions()
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const invalidateMap = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.map.getMapById.queryKey(map.id),
    });

  const handleFile = async (file: File) => {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const uploaded = await uploadAsset({ data: formData });
      await setBackground({ mapId: map.id, assetId: uploaded.id });
      await invalidateMap();
      toast.success(t`Background updated`);
    } catch (error) {
      if (Error.isError(error)) {
        toast.error(t`Error during action`, { description: error.message });
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemove = async () => {
    try {
      await setBackground({ mapId: map.id, assetId: null });
      await invalidateMap();
      toast.success(t`Background removed`);
    } catch (error) {
      if (Error.isError(error)) {
        toast.error(t`Error during action`, { description: error.message });
      }
    }
  };

  return (
    <div className='flex flex-col gap-4 p-4'>
      <div className='flex items-center gap-2'>
        <ImageIcon className='size-4 text-muted-foreground' />
        <h3 className='text-sm font-medium'>{t`Map background`}</h3>
      </div>

      {map.backgroundUrl ? (
        <div className='flex flex-col gap-3'>
          <div className='overflow-hidden rounded-lg border border-border bg-black/40'>
            <img
              alt=''
              className='aspect-square w-full object-cover'
              src={map.backgroundUrl}
            />
          </div>
          <div className='flex gap-2'>
            <Button
              className='flex-1'
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              size='sm'
              variant='outline'>
              <Upload className='size-4' />
              {uploading ? t`Uploading` : t`Replace texture`}
            </Button>
            <Button
              disabled={uploading}
              onClick={handleRemove}
              size='sm'
              variant='outline'>
              <Trash2 className='size-4' />
              {t`Remove`}
            </Button>
          </div>
        </div>
      ) : (
        <div className='flex flex-col gap-3'>
          <p className='text-sm text-muted-foreground'>
            t`No background texture yet`
          </p>
          <Button
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            size='sm'>
            <Upload className='size-4' />
            {uploading ? t`Uploading` : t`Upload texture`}
          </Button>
          <p className='text-xs text-muted-foreground'>
            {t`
              JPEG, PNG, or WebP up to 8 MB. The image is stretched to fill the
              map grid.`}
          </p>
        </div>
      )}

      <input
        accept='image/jpeg,image/png,image/webp'
        className='hidden'
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            void handleFile(file);
          }
        }}
        ref={fileInputRef}
        type='file'
      />
    </div>
  );
}
