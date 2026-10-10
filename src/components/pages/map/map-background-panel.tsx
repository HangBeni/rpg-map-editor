import { useLingui } from '@lingui/react/macro';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useRouteContext } from '@tanstack/react-router';
import { Crop, Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { Button, buttonVariants } from '@/components/ui/button';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import { uploadAsset } from '@/server/upload-asset';
import { cn } from '@/utils';
import { compressImage } from '@/utils/image-upload';

export function MapBackgroundPanel({ map }: { map: MapWithChunks }) {
  const { t } = useLingui();
  const { queryClient, trpc } = useRouteContext({
    from: '/_protected',
  });
  const { mutateAsync: setBackground } = useMutation(
    trpc.map.setBackground.mutationOptions()
  );
  const { mutateAsync: removeAsset } = useMutation(
    trpc.asset.remove.mutationOptions()
  );

  const { data: storedTextures } = useQuery(trpc.asset.list.queryOptions());

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const invalidate = async () =>
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: trpc.map.getMapById.pathKey(),
      }),
      queryClient.invalidateQueries({
        queryKey: trpc.asset.list.queryKey(),
      }),
    ]);

  const { mutateAsync: uploadFile, isPending: uploading } = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('file', await compressImage(file));
      const uploaded = await uploadAsset({ data: formData });
      await setBackground({ mapId: map.id, assetId: uploaded.id });
    },
    onSuccess: async () => {
      await invalidate();
      toast.success(t`Background updated`);
    },
    onError: (error) => {
      if (Error.isError(error)) {
        toast.error(t`Error during action`, { description: error.message });
      }
    },
    onSettled: () => {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    },
  });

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
    <div className='flex h-full flex-col gap-4 overflow-y-auto p-4'>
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
              type='button'
              className='flex-1'
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              size='sm'
              variant='outline'>
              <Upload className='size-4' />
              {uploading ? t`Uploading` : t`Replace texture`}
            </Button>
            <Button
              type='button'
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
            {t`No background texture yet`}
          </p>
          <Button
            type='button'
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            size='sm'>
            <Upload className='size-4' />
            {uploading ? t`Uploading` : t`Upload texture`}
          </Button>
          <p className='text-xs text-muted-foreground'>
            {t`
              JPEG, PNG, or WebP up to 8 MB. The image is stretched to fill the
              active area, which grows square (1:1) when content is placed
              outside it. Drag the area handles on the canvas to resize it.`}
          </p>
        </div>
      )}

      {(storedTextures?.length ?? 0) > 0 && (
        <div className='flex flex-col gap-2'>
          <p className='text-xs font-medium text-muted-foreground'>
            {t`Stored textures`}
          </p>
          <div className='grid grid-cols-2 gap-2'>
            {storedTextures?.map((texture) => {
              const selected = texture.id === map.backgroundAssetId;
              return (
                <div className='group relative' key={texture.id}>
                  <button
                    className={cn(
                      'relative aspect-square w-full overflow-hidden rounded-md border transition-colors',
                      selected
                        ? 'border-primary ring-2 ring-primary/50'
                        : 'border-border hover:border-muted-foreground'
                    )}
                    disabled={uploading}
                    onClick={async () => {
                      await handleSelect(texture.id);
                    }}
                    type='button'>
                    {texture.previewUrl && (
                      <img
                        alt=''
                        className='size-full object-cover'
                        src={texture.previewUrl}
                      />
                    )}
                    {texture.isDerived && (
                      <span
                        aria-label={t`Manipulated image`}
                        className='absolute bottom-1 left-0.5 rounded bg-black p-1 text-white'>
                        <Crop className='size-3' />
                      </span>
                    )}
                  </button>
                  <div className='absolute top-0.5 right-0.5 flex gap-0.5 opacity-0 transition-opacity group-hover:opacity-100'>
                    <Link
                      to='/asset/$id'
                      params={{ id: texture.id }}
                      from='/map/$id'
                      aria-label={t`Crop and rotate image`}
                      className={cn(
                        buttonVariants({ variant: 'default', size: 'icon' }),
                        'hover:bg-sky-600'
                      )}>
                      <Crop className='size-3' />
                    </Link>
                    <Button
                      aria-label={t`Delete image`}
                      disabled={
                        deletingId === texture.id ||
                        texture.id === map.backgroundAssetId
                      }
                      onClick={async () => {
                        await handleDelete(texture.id);
                      }}
                      variant='destructive'
                      className={cn(
                        buttonVariants({
                          variant: 'destructive',
                          size: 'icon',
                        }),
                        'bg-red-500! hover:bg-red-700! focus:ring-red-600'
                      )}
                      type='button'
                      size='icon'>
                      <Trash2 className='size-3' />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <input
        accept='image/jpeg,image/png,image/webp'
        className='hidden'
        onChange={async (event) => {
          const file = event.target.files?.[0];
          if (file) {
            await uploadFile(file);
          }
        }}
        ref={fileInputRef}
        type='file'
      />
    </div>
  );
}
