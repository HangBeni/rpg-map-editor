import { useLingui } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import {
  createFileRoute,
  Link,
  redirect,
  useBlocker,
} from '@tanstack/react-router';
import {
  ArrowLeft,
  ImageOff,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Save,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
import { Button } from '@/components/ui/button';
import { Loader } from '@/components/ui/loader';
import { manipulateAvatar } from '@/server/manipulate-avatar';
import {
  initialPortrait,
  portraitFrame,
  rotatePortrait,
  type ImageSize,
} from '@/utils/avatar-crop';

export const Route = createFileRoute('/_protected/avatar')({
  loader: async ({ context: { auth, queryClient, trpc } }) => {
    if (!auth) {
      throw redirect({ to: '/login' });
    }
    const me = await queryClient.query(trpc.user.me.queryOptions());
    if (!me?.image) {
      throw redirect({ to: '/settings' });
    }
    return { imageUrl: me.image, name: me.name };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useLingui();
  const { imageUrl, name } = Route.useLoaderData();
  const [loaded, setLoaded] = useState<{
    url: string;
    image: ImageSize | 'error';
  } | null>(null);
  const image = loaded?.url === imageUrl ? loaded.image : null;
  useEffect(() => {
    const source = new Image();
    source.onload = () =>
      setLoaded({
        url: imageUrl,
        image: { width: source.naturalWidth, height: source.naturalHeight },
      });
    source.onerror = () => setLoaded({ url: imageUrl, image: 'error' });
    source.src = imageUrl;
    return () => {
      source.onload = source.onerror = null;
    };
  }, [imageUrl]);

  return (
    <div className='mx-auto w-full max-w-[57rem] px-4 py-3 min-[375px]:pt-4 sm:px-7 sm:py-8'>
      <header className='mb-3 flex items-center gap-3 min-[375px]:mb-4 sm:mb-6 sm:gap-4'>
        <Button asChild size='icon' variant='ghost' className='size-11'>
          <Link to='/settings' aria-label={t`Back to settings`}>
            <ArrowLeft className='size-5' />
          </Link>
        </Button>
        <h1 className='font-ornament text-xl tracking-tight min-[390px]:text-2xl sm:text-3xl'>{t`Edit profile picture`}</h1>
        <span
          aria-hidden
          className='hidden h-1 flex-1 border-y border-border before:block before:size-2 before:-translate-y-0.75 before:rotate-45 before:bg-primary sm:block'
        />
      </header>
      {image === 'error' ? (
        <div
          className='pxl-panel grid justify-items-center gap-5 p-8 text-center'
          role='alert'>
          <ImageOff className='size-8 text-muted-foreground' />
          <p>{t`We couldn’t load your picture. Go back to Settings and choose another one.`}</p>
          <Button asChild>
            <Link to='/settings'>{t`Back to settings`}</Link>
          </Button>
        </div>
      ) : image ? (
        <PortraitEditor image={image} imageUrl={imageUrl} name={name} />
      ) : (
        <Loader />
      )}
    </div>
  );
}

function PortraitEditor({
  image,
  imageUrl,
  name,
}: {
  image: ImageSize;
  imageUrl: string;
  name: string;
}) {
  const { t } = useLingui();
  const { queryClient, trpc } = Route.useRouteContext();
  const navigate = Route.useNavigate();
  const [edit, setEdit] = useState(initialPortrait);
  const frameRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    scale: number;
  } | null>(null);
  const { x, y, crop } = portraitFrame(image, edit);
  const changedCrop = edit.zoom !== 100 || x !== 0 || y !== 0;
  const changed = changedCrop || edit.rotation !== 0;
  const blocker = useBlocker({
    shouldBlockFn: () => changed,
    enableBeforeUnload: changed,
    withResolver: true,
  });
  const save = useMutation({
    mutationFn: () =>
      manipulateAvatar({
        data: {
          rotation: String(edit.rotation),
          // A rotation alone should keep the full rectangular source.
          crop: changedCrop ? crop : undefined,
        },
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: trpc.user.me.queryKey() }),
        queryClient.invalidateQueries({ queryKey: ['user'] }),
      ]);
      toast.success(t`Profile picture updated`);
      await navigate({ to: '/settings', replace: true, ignoreBlocker: true });
    },
    onError: (error) =>
      toast.error(t`We couldn’t save your picture. Try again.`, {
        description: error.message,
      }),
  });

  function zoom(value: number) {
    setEdit({ ...edit, x, y, zoom: Math.min(300, Math.max(100, value)) });
  }

  const portrait = (
    <img
      alt=''
      draggable={false}
      src={imageUrl}
      className='pointer-events-none absolute max-w-none select-none'
      style={{
        width: `${(image.width / crop.width) * 100}%`,
        height: `${(image.height / crop.height) * 100}%`,
        left: `${50 + (x / crop.width) * 100}%`,
        top: `${50 + (y / crop.height) * 100}%`,
        transform: `translate(-50%, -50%) rotate(${edit.rotation}deg)`,
      }}
    />
  );

  return (
    <div className='pxl-panel mx-auto grid max-w-md md:max-w-none md:grid-cols-[minmax(0,1fr)_20rem] lg:grid-cols-[minmax(0,1fr)_22rem]'>
      <div className='flex flex-col items-center justify-center gap-2 border-b-2 border-[var(--pxl-edge)] bg-[#14111c] p-2 min-[375px]:gap-3 min-[375px]:p-3 sm:gap-4 sm:p-5 md:border-r-2 md:border-b-0'>
        <div
          role='group'
          aria-label={t`Position your picture`}
          aria-describedby='portrait-help'
          tabIndex={0}
          className='relative grid aspect-square w-full max-w-[clamp(11rem,100svh-28rem,22rem)] cursor-grab touch-none place-items-center overflow-hidden bg-[#241f31] select-none active:cursor-grabbing min-[375px]:max-w-[clamp(11rem,100svh-31rem,22rem)] md:max-w-[min(26rem,56svh)]'
          onPointerDown={(event) => {
            if (
              save.isPending ||
              event.button !== 0 ||
              !event.isPrimary ||
              !frameRef.current
            )
              return;
            event.currentTarget.setPointerCapture(event.pointerId);
            const scale =
              crop.width / frameRef.current.getBoundingClientRect().width;
            drag.current = {
              id: event.pointerId,
              x: event.clientX - x / scale,
              y: event.clientY - y / scale,
              scale,
            };
          }}
          onPointerMove={(event) => {
            const start = drag.current;
            if (!start || event.pointerId !== start.id || save.isPending)
              return;
            setEdit({
              ...edit,
              x: (event.clientX - start.x) * start.scale,
              y: (event.clientY - start.y) * start.scale,
            });
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onKeyDown={(event) => {
            if (save.isPending) return;
            const step = event.shiftKey
              ? 1
              : Math.max(1, Math.round(crop.width / 50));
            let dx = 0;
            let dy = 0;
            switch (event.key) {
              case 'ArrowLeft':
                dx = -step;
                break;
              case 'ArrowRight':
                dx = step;
                break;
              case 'ArrowUp':
                dy = -step;
                break;
              case 'ArrowDown':
                dy = step;
                break;
              default:
                return;
            }
            event.preventDefault();
            setEdit({ ...edit, x: x + dx, y: y + dy });
          }}>
          <div ref={frameRef} className='relative size-[84%]'>
            {portrait}
            <div className='absolute inset-0 rounded-full shadow-[0_0_0_100vmax_#100c20b8] ring-2 ring-[#ffde92]' />
          </div>
        </div>
        <p id='portrait-help' className='text-center text-sm text-[#d9cee4]'>
          {image.width === image.height && edit.zoom === 100 ? (
            t`Zoom in to move the picture.`
          ) : (
            <>
              <span className='md:hidden'>{t`Drag the picture into place.`}</span>
              <span className='hidden md:inline'>{t`Drag the picture or use the arrow keys to move it.`}</span>
            </>
          )}
        </p>
      </div>
      <div className='flex min-w-0 flex-col justify-center gap-3 p-4 min-[375px]:gap-4 min-[375px]:p-5 sm:gap-5 sm:p-7'>
        <div className='hidden min-w-0 items-center gap-4 border-b border-border pb-5 md:flex'>
          <div className='relative size-20 shrink-0 overflow-hidden rounded-full border-4 border-double border-[#e9bd65] bg-[#242238] ring-2 ring-[#171537]/80'>
            {portrait}
          </div>
          <div className='min-w-0'>
            <p className='text-sm text-muted-foreground'>{t`Preview`}</p>
            <p className='truncate text-xl font-semibold'>{name}</p>
          </div>
        </div>
        <div>
          <label
            htmlFor='portrait-zoom'
            className='flex justify-between text-sm font-semibold min-[375px]:text-base'>
            {t`Zoom`}
            <span
              aria-hidden
              className='font-normal text-muted-foreground tabular-nums'>
              {edit.zoom}%
            </span>
          </label>
          <div className='mt-1 flex items-center gap-4 min-[375px]:mt-2'>
            <Button
              size='icon'
              variant='ghost'
              className='size-11'
              aria-label={t`Zoom out`}
              disabled={save.isPending || edit.zoom === 100}
              onClick={() => zoom(edit.zoom - 10)}>
              <Minus />
            </Button>
            <input
              id='portrait-zoom'
              type='range'
              min={100}
              max={300}
              value={edit.zoom}
              aria-valuetext={`${edit.zoom}%`}
              disabled={save.isPending}
              onChange={(e) => zoom(e.target.valueAsNumber)}
              className='h-11 min-w-0 flex-1 cursor-pointer accent-primary'
            />
            <Button
              size='icon'
              variant='ghost'
              className='size-11'
              aria-label={t`Zoom in`}
              disabled={save.isPending || edit.zoom === 300}
              onClick={() => zoom(edit.zoom + 10)}>
              <Plus />
            </Button>
          </div>
        </div>
        <div className='flex items-center gap-3'>
          <Button
            size='icon'
            variant='outline'
            className='size-11'
            aria-label={t`Rotate left`}
            disabled={save.isPending}
            onClick={() => setEdit(rotatePortrait({ ...edit, x, y }, -1))}>
            <RotateCcw className='size-5' />
          </Button>
          <Button
            size='icon'
            variant='outline'
            className='size-11'
            aria-label={t`Rotate right`}
            disabled={save.isPending}
            onClick={() => setEdit(rotatePortrait({ ...edit, x, y }, 1))}>
            <RotateCw className='size-5' />
          </Button>
          <Button
            variant='ghost'
            className='ml-auto h-11'
            disabled={!changed || save.isPending}
            onClick={() => setEdit(initialPortrait)}>{t`Reset`}</Button>
        </div>
        <div className='space-y-3 border-t border-border pt-3 min-[375px]:space-y-4 min-[375px]:pt-4 sm:pt-5'>
          <p className='text-sm text-muted-foreground'>{t`Saving replaces your current profile picture.`}</p>
          <Button
            className='h-11 w-full text-base'
            loading={save.isPending}
            disabled={!changed}
            onClick={() => save.mutate()}>
            <Save />
            {t`Save changes`}
          </Button>
        </div>
      </div>
      <BlockerDialog
        open={blocker.status === 'blocked'}
        onCancel={() => blocker.reset?.()}
        onProceed={blocker.proceed}
        pending={save.isPending}
        title={t`Discard unsaved changes?`}
        description={t`Your profile picture will stay as it is.`}
        confirmLabel={t`Discard changes`}
      />
    </div>
  );
}
