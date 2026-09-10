import { useLingui } from '@lingui/react/macro';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import { uploadAsset } from '@/server/upload-asset';

export function MapBackgroundPanel({ map }: { map: MapWithChunks }) {
  const { t } = useLingui();
  const { queryClient, trpc } = useRouteContext({
    from: '/_protected/map/$id',
  });
  const { mutateAsync: setBackground } = useMutation(
    trpc.map.setBackground.mutationOptions()
  );
  const { mutateAsync: removeAsset } = useMutation(
    trpc.asset.remove.mutationOptions()
  );
  const { data: storedTextures = [] } = useQuery(
    trpc.asset.list.queryOptions()
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const invalidate = async () =>
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: trpc.map.getMapById.queryKey(map.id),
      }),
      queryClient.invalidateQueries({
        queryKey: trpc.asset.list.queryKey(),
      }),
    ]);

  const handleFile = async (file: File) => {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const uploaded = await uploadAsset({ data: formData });
      await setBackground({ mapId: map.id, assetId: uploaded.id });
      await invalidate();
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

  const handleSelect = async (assetId: string) => {
    if (assetId === map.backgroundAssetId) return;
    try {
      await setBackground({ mapId: map.id, assetId });
      await invalidate();
      toast.success(t`Background updated`);
    } catch (error) {
      if (Error.isError(error)) {
        toast.error(t`Error during action`, { description: error.message });
      }
    }
  };

  const handleDelete = async (assetId: string) => {
    setDeletingId(assetId);
    try {
      await removeAsset({ id: assetId });
      await invalidate();
      toast.success(t`Texture deleted`);
    } catch (error) {
      if (Error.isError(error)) {
        toast.error(t`Error during action`, { description: error.message });
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleRemove = async () => {
    try {
      await setBackground({ mapId: map.id, assetId: null });
      await invalidate();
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

      {storedTextures.length > 0 && (
        <div className='flex flex-col gap-2'>
          <p className='text-xs font-medium text-muted-foreground'>
            {t`Stored textures`}
          </p>
          <div className='grid grid-cols-3 gap-2'>
            {storedTextures.map((texture) => {
              const selected = texture.id === map.backgroundAssetId;
              return (
                <div className='group relative' key={texture.id}>
                  <button
                    className={`aspect-square w-full overflow-hidden rounded-md border transition-colors ${
                      selected
                        ? 'border-primary ring-2 ring-primary/50'
                        : 'border-border hover:border-muted-foreground'
                    }`}
                    disabled={uploading}
                    onClick={() => void handleSelect(texture.id)}
                    type='button'>
                    {texture.previewUrl && (
                      <img
                        alt=''
                        className='size-full object-cover'
                        src={texture.previewUrl}
                      />
                    )}
                  </button>
                  <button
                    className='absolute top-0.5 right-0.5 rounded bg-black/60 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-red-600'
                    disabled={deletingId === texture.id}
                    onClick={() => void handleDelete(texture.id)}
                    type='button'>
                    <Trash2 className='size-3' />
                  </button>
                </div>
              );
            })}
          </div>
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
