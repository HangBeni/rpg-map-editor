import { useLingui } from '@lingui/react/macro';
import { useSelector } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import {
  useBlocker,
  useNavigate,
  useRouteContext,
} from '@tanstack/react-router';
import { ArrowLeft, Crop, RotateCcw, RotateCw, Save } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
import { Button } from '@/components/ui/button';
import type { TokenTemplateForm } from '@/db/schemas/token-template/validation';
import { manipulateAsset } from '@/server/manipulate-asset';
import { manipulateAvatar } from '@/server/manipulate-avatar';
import { useAppForm } from '@/utils/form';

type Rotation = 0 | 90 | 180 | 270;
/** Crop rectangle normalized to 0..1 in the displayed (rotated) frame. */
type CropRect = { h: number; w: number; x: number; y: number };

/**
 * Asset/token/template targets create a new asset, optionally attaching it
 * as an icon. Avatar edits replace the user's image URL without an asset row.
 */
export type ManipulatorTarget =
  | { assetId: string; type: 'asset' }
  | { type: 'avatar' }
  | {
      assetId: string;
      token: {
        id: string;
        mapId: string;
        metadata: Record<string, unknown>;
        version: number;
      };
      type: 'token';
    }
  | { assetId: string; template: TokenTemplateForm; type: 'template' };

export function AssetManipulator({
  imageUrl,
  target,
}: {
  imageUrl: string;
  target: ManipulatorTarget;
}) {
  const { t } = useLingui();
  const { queryClient, trpc, trpcClient } = useRouteContext({
    from: '/_protected',
  });
  const [natural, setNatural] = useState<{
    height: number;
    width: number;
  } | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  const { mutateAsync: save, isPending } = useMutation({
    mutationFn: async ({
      rotation,
      crop,
    }: {
      rotation: Rotation;
      crop: CropRect | null;
    }) => {
      const cropPixels =
        crop && rotW > 0 && rotH > 0
          ? {
              height: Math.max(1, Math.round(crop.h * rotH)),
              left: Math.round(crop.x * rotW),
              top: Math.round(crop.y * rotH),
              width: Math.max(1, Math.round(crop.w * rotW)),
            }
          : undefined;
      if (target.type === 'avatar') {
        return manipulateAvatar({
          data: {
            crop: cropPixels,
            rotation: String(rotation),
          },
        });
      }
      const { id: newAssetId } = await manipulateAsset({
        data: {
          assetId: target.assetId,
          rotation: String(rotation),
          crop: cropPixels,
        },
      });
      if (target.type === 'token') {
        await trpcClient.token.update.mutate({
          expectedVersion: target.token.version,
          id: target.token.id,
          metadata: { ...target.token.metadata, iconAssetId: newAssetId },
        });
        return;
      }
      if (target.type === 'template') {
        await trpcClient.tokenTemplate.upsert.mutate({
          ...target.template,
          expectedVersion: target.template.version,
          iconAssetId: newAssetId,
        });
      }
    },
    onSuccess: async () => {
      toast.success(t`Manipulated image saved`);
      form.reset();
      if (target.type === 'avatar') {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: trpc.user.me.queryKey(),
          }),
          queryClient.invalidateQueries({ queryKey: ['user'] }),
        ]);
      } else if (target.type === 'token') {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: trpc.token.getForMap.queryKey({
              id: target.token.id,
              mapId: target.token.mapId,
            }),
          }),
          queryClient.invalidateQueries({
            queryKey: trpc.token.listForMap.queryKey({
              mapId: target.token.mapId,
            }),
          }),
        ]);
      } else if (target.type === 'template') {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: trpc.tokenTemplate.getById.queryKey({
              id: target.template.id!,
            }),
          }),
          queryClient.invalidateQueries({
            queryKey: trpc.tokenTemplate.list.pathKey(),
          }),
        ]);
      } else {
        await queryClient.invalidateQueries({
          queryKey: trpc.asset.list.queryKey(),
        });
      }
      goBack();
    },
    onError: (error) => {
      if (Error.isError(error)) {
        toast.error(t`Error during action`, { description: error.message });
      }
    },
  });

  const form = useAppForm({
    defaultValues: { rotation: 0 as Rotation, crop: null as CropRect | null },
    onSubmit: async ({ value }) => {
      if (isPending || (value.rotation === 0 && !value.crop)) return;
      try {
        await save(value);
      } catch {
        // The mutation reports the error and preserves the edit.
      }
    },
  });
  const { rotation, crop } = useSelector(form.store, (state) => state.values);
  const { proceed, reset, status } = useBlocker({
    shouldBlockFn: () => form.state.isDirty,
    enableBeforeUnload: () => form.state.isDirty,
    withResolver: true,
  });
  const setCrop = (
    value: CropRect | null | ((previous: CropRect | null) => CropRect | null)
  ) => form.setFieldValue('crop', value);
  const setRotation = (value: (previous: Rotation) => Rotation) =>
    form.setFieldValue('rotation', value);
  // Cached images can complete before React attaches onLoad.
  useEffect(() => {
    const image = imageRef.current;
    if (image?.complete && image.naturalWidth > 0) {
      setNatural({
        height: image.naturalHeight,
        width: image.naturalWidth,
      });
    }
  }, [imageUrl]);

  const navigate = useNavigate();
  const goBack = () => {
    if (window.history.length <= 2) {
      navigate({ to: '/settings/assets' });
    } else {
      window.history.back();
    }
  };

  const rotW = natural
    ? rotation % 180 !== 0
      ? natural.height
      : natural.width
    : 0;
  const rotH = natural
    ? rotation % 180 !== 0
      ? natural.width
      : natural.height
    : 0;
  const hasChanges = rotation !== 0 || !!crop;

  const pointFromEvent = (event: React.PointerEvent) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  };

  return (
    <form.Form
      form={form}
      className='mx-auto flex min-h-svh w-full max-w-2xl flex-col gap-4 p-4'
      submitDisabled={isPending}>
      <div className='flex items-center justify-between gap-2'>
        <div className='flex items-center gap-2'>
          <Button
            type='button'
            aria-label={t`Go back`}
            onClick={goBack}
            size='icon'
            variant='ghost'>
            <ArrowLeft className='size-4' />
          </Button>
          <div className='flex items-center gap-2'>
            <Crop className='size-4 text-muted-foreground' />
            <h1 className='text-sm font-medium'>{t`Edit image`}</h1>
          </div>
        </div>
        <form.SubmitButton
          disabled={!hasChanges || isPending}
          size='sm'
          loading={isPending}>
          <Save className='size-4' />
          {t`Save`}
        </form.SubmitButton>
      </div>

      <div
        className='pxl-frame relative mx-auto w-full max-w-xl overflow-hidden bg-workspace'
        style={{ aspectRatio: rotW ? `${rotW} / ${rotH}` : '1 / 1' }}>
        <img
          alt=''
          className='absolute top-1/2 left-1/2 select-none'
          draggable={false}
          onLoad={(event) =>
            setNatural({
              height: event.currentTarget.naturalHeight,
              width: event.currentTarget.naturalWidth,
            })
          }
          ref={imageRef}
          src={imageUrl}
          style={{
            height: natural ? `${(natural.height / rotH) * 100}%` : '100%',
            transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
            width: natural ? `${(natural.width / rotW) * 100}%` : '100%',
          }}
        />
        <div
          className='absolute inset-0 cursor-crosshair touch-none'
          onPointerDown={(event) => {
            if (isPending || form.state.isSubmitting) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            const point = pointFromEvent(event);
            dragStartRef.current = point;
            setCrop({ h: 0, w: 0, x: point.x, y: point.y });
          }}
          onPointerMove={(event) => {
            const start = dragStartRef.current;
            if (!start) return;
            const point = pointFromEvent(event);
            setCrop({
              h: Math.abs(point.y - start.y),
              w: Math.abs(point.x - start.x),
              x: Math.min(start.x, point.x),
              y: Math.min(start.y, point.y),
            });
          }}
          onPointerUp={() => {
            dragStartRef.current = null;
            setCrop((previous) => {
              if (previous && previous.w < 0.01 && previous.h < 0.01) {
                return null;
              }
              return previous;
            });
          }}
          ref={overlayRef}>
          {crop && (
            <div
              className='pointer-events-none absolute border-2 border-white/90'
              style={{
                boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.5)',
                height: `${crop.h * 100}%`,
                left: `${crop.x * 100}%`,
                top: `${crop.y * 100}%`,
                width: `${crop.w * 100}%`,
              }}
            />
          )}
        </div>
      </div>

      <div className='flex items-center justify-center gap-2'>
        <Button
          type='button'
          aria-label={t`Rotate left`}
          disabled={isPending}
          onClick={() =>
            setRotation((previous) =>
              previous === 0 ? 270 : ((previous - 90) as Rotation)
            )
          }
          size='icon'
          variant='outline'>
          <RotateCcw className='size-4' />
        </Button>
        <Button
          type='button'
          aria-label={t`Rotate right`}
          disabled={isPending}
          onClick={() =>
            setRotation((previous) =>
              previous === 270 ? 0 : ((previous + 90) as Rotation)
            )
          }
          size='icon'
          variant='outline'>
          <RotateCw className='size-4' />
        </Button>
        <Button
          type='button'
          disabled={!hasChanges || isPending}
          onClick={() => {
            form.reset();
          }}
          size='sm'
          variant='outline'>
          {t`Reset`}
        </Button>
      </div>
      <p className='text-center text-xs text-muted-foreground'>
        {t`
        Drag on the image to select a crop area. The original image is kept;
        the result is saved as a new image.
      `}
      </p>
      <BlockerDialog
        open={status === 'blocked'}
        onCancel={() => reset?.()}
        onProceed={() => proceed?.()}
      />
    </form.Form>
  );
}
