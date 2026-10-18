import { useLingui } from '@lingui/react/macro';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import {
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Pause,
  Play,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { subscribeCollection } from '@/collections/utils/subscribe';
import { Button } from '@/components/ui/button';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from '@/components/ui/carousel';
import { RefetchChannel } from '@/utils/refetch-channels';

export function GmSessionPresentation({
  mapId,
  sessionId,
  canManage,
  externalSubscription = false,
}: {
  mapId: string;
  sessionId: string;
  canManage: boolean;
  externalSubscription?: boolean;
}) {
  const { t } = useLingui();
  const { queryClient, trpc, trpcClient } = useRouteContext({
    from: '/_protected',
  });
  const query = useQuery({
    ...trpc.gmSessionCue.getState.queryOptions({ sessionId }),
    retry: false,
    refetchOnWindowFocus: 'always',
  });
  const refresh = () =>
    queryClient.invalidateQueries(
      trpc.gmSessionCue.getState.queryOptions({ sessionId })
    );
  const clearVisual = useMutation(
    trpc.gmSessionCue.clearVisual.mutationOptions({
      onSuccess: refresh,
      onError: (error) => {
        toast.error(error.message);
        void refresh();
      },
    })
  );
  const controlAudio = useMutation(
    trpc.gmSessionCue.controlAudio.mutationOptions({
      onSuccess: refresh,
      onError: (error) => {
        toast.error(error.message);
        void refresh();
      },
    })
  );
  const navigateImage = useMutation(
    trpc.gmSessionCue.navigateImage.mutationOptions({
      onSuccess: refresh,
      onError: (error) => {
        toast.error(error.message);
        void refresh();
      },
    })
  );
  const audioRef = useRef<HTMLAudioElement>(null);
  const mediaRetries = useRef(new Set<string>());
  const [expiredUpdatedAt, setExpiredUpdatedAt] = useState<number | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [audioFinished, setAudioFinished] = useState(false);
  const [audioFailed, setAudioFailed] = useState(false);
  const [failedImageKey, setFailedImageKey] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [dismissed, setDismissed] = useState<{
    id: string;
    revision: number;
  } | null>(null);
  const [carouselApi, setCarouselApi] = useState<CarouselApi | null>(null);
  const presentation =
    query.isError ||
    expiredUpdatedAt === query.dataUpdatedAt ||
    query.data?.mapId !== mapId
      ? null
      : query.data;
  const visual = presentation?.visual;
  const imageKey = visual
    ? JSON.stringify([
        visual.id,
        visual.revision,
        visual.url,
        visual.imageIndex,
      ])
    : null;
  const imageFailed = imageKey !== null && failedImageKey === imageKey;
  const sharedAudio = presentation?.audio;
  const audio = canManage ? null : sharedAudio;
  const visible =
    !canManage &&
    visual &&
    !(dismissed?.id === visual.id && dismissed.revision === visual.revision);

  useEffect(() => {
    if (externalSubscription) return;
    const subscription = subscribeCollection(
      trpcClient,
      mapId,
      RefetchChannel.mapGmPresentation(mapId),
      () => {
        void queryClient.invalidateQueries(
          trpc.gmSessionCue.getState.queryOptions({ sessionId })
        );
      }
    );
    return () => subscription.unsubscribe();
  }, [externalSubscription, mapId, queryClient, sessionId, trpc, trpcClient]);

  useEffect(() => {
    if (
      carouselApi &&
      visual?.kind === 'image' &&
      visual.images &&
      visual.imageIndex !== undefined
    ) {
      carouselApi.scrollTo(visual.imageIndex);
    }
  }, [carouselApi, visual?.kind, visual?.images, visual?.imageIndex]);

  const expiresInMs = query.data?.expiresInMs;
  useEffect(() => {
    if (expiresInMs === undefined) return;
    const timeout = setTimeout(
      () => {
        setExpiredUpdatedAt(query.dataUpdatedAt);
        void queryClient.invalidateQueries(
          trpc.gmSessionCue.getState.queryOptions({ sessionId })
        );
      },
      Math.max(
        1000,
        expiresInMs - Math.max(0, Date.now() - query.dataUpdatedAt)
      )
    );
    return () => clearTimeout(timeout);
  }, [expiresInMs, query.dataUpdatedAt, queryClient, sessionId, trpc]);

  // The query samples playback position on the database clock. Add only the
  // time elapsed since this browser received that sample, avoiding clock skew.
  const synchronizeAudio = useCallback(
    (start: boolean) => {
      const element = audioRef.current;
      if (!element || !audio || element.readyState < 1) return;
      element.pause();
      const elapsed =
        audio.status === 'playing'
          ? Math.max(0, Date.now() - query.dataUpdatedAt)
          : 0;
      const position = (audio.positionMs + elapsed) / 1000;
      if (Number.isFinite(element.duration) && position >= element.duration) {
        setAudioFinished(true);
        return;
      }
      setAudioFinished(false);
      element.currentTime = position;
      if (audio.status === 'paused' || !start) return;
      void element.play().then(
        () => setAudioBlocked(false),
        () => setAudioBlocked(true)
      );
    },
    [audio, query.dataUpdatedAt]
  );

  useEffect(() => {
    const element = audioRef.current;
    if (!element || !audio) return;
    setAudioFailed(false);
    setAudioBlocked(false);
    const loaded = () => synchronizeAudio(soundEnabled);
    element.addEventListener('loadedmetadata', loaded);
    synchronizeAudio(soundEnabled);
    return () => {
      element.removeEventListener('loadedmetadata', loaded);
      element.pause();
    };
  }, [audio, soundEnabled, synchronizeAudio]);

  useEffect(() => {
    const element = audioRef.current;
    if (element) {
      element.muted = muted;
      element.volume = volume;
    }
  }, [audio?.id, audio?.url, muted, volume]);

  const mediaError = (
    slot: 'visual' | 'audio',
    id: string,
    revision: number
  ) => {
    const key = slot + ':' + id + ':' + revision;
    if (mediaRetries.current.has(key)) {
      if (slot === 'audio') setAudioFailed(true);
      else setFailedImageKey(imageKey);
      return;
    }
    mediaRetries.current.add(key);
    // Refresh an expired signed URL once; a genuinely broken object gets a retry UI.
    void refresh();
  };

  const enableSound = () => {
    setSoundEnabled(true);
    synchronizeAudio(true);
  };
  const panelClass =
    'pxl-panel pointer-events-auto absolute right-3 bottom-24 z-40 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-2 rounded-md border border-border bg-popover p-2 text-sm text-foreground shadow-lg';

  if (query.isError)
    return (
      <div role='alert' className={panelClass}>
        <span>{t`Session presentation is unavailable.`}</span>
        <Button
          size='sm'
          variant='outline'
          onClick={() => query.refetch()}>{t`Retry`}</Button>
      </div>
    );
  if (!presentation) return null;

  if (canManage)
    return visual || sharedAudio ? (
      <div aria-label={t`Player presentation controls`} className={panelClass}>
        {visual && (
          <>
            <span>
              {visual.kind === 'text'
                ? t`Text shared with players`
                : t`Picture shared with players`}
            </span>
            {visual.kind === 'image' &&
              visual.images &&
              visual.images.length > 1 && (
                <div className='relative inline-flex items-center'>
                  <Button
                    size='sm'
                    variant='outline'
                    disabled={navigateImage.isPending}
                    onClick={() =>
                      navigateImage.mutate({
                        sessionId,
                        expectedRevision: visual.revision,
                        direction: 'prev',
                      })
                    }>
                    <ChevronLeft aria-hidden='true' className='size-4' />
                  </Button>
                  <img
                    alt={visual.altText ?? ''}
                    className='mx-1 h-16 w-auto max-w-40 rounded object-contain'
                    src={visual.url ?? undefined}
                  />
                  <Button
                    size='sm'
                    variant='outline'
                    disabled={navigateImage.isPending}
                    onClick={() =>
                      navigateImage.mutate({
                        sessionId,
                        expectedRevision: visual.revision,
                        direction: 'next',
                      })
                    }>
                    <ChevronRight aria-hidden='true' className='size-4' />
                  </Button>
                </div>
              )}
            <Button
              size='sm'
              variant='outline'
              disabled={clearVisual.isPending}
              onClick={() =>
                clearVisual.mutate({
                  sessionId,
                  expectedRevision: visual.revision,
                })
              }>
              <EyeOff aria-hidden='true' className='size-4' />
              {t`Hide`}
            </Button>
          </>
        )}
        {sharedAudio && (
          <>
            <span>
              {sharedAudio.status === 'paused'
                ? t`Player audio paused`
                : t`Player audio playing`}
            </span>
            <Button
              size='sm'
              variant='outline'
              disabled={controlAudio.isPending}
              onClick={() =>
                controlAudio.mutate({
                  sessionId,
                  expectedRevision: sharedAudio.revision,
                  action: sharedAudio.status === 'paused' ? 'resume' : 'pause',
                })
              }>
              {sharedAudio.status === 'paused' ? (
                <Play aria-hidden='true' className='size-4' />
              ) : (
                <Pause aria-hidden='true' className='size-4' />
              )}
              {sharedAudio.status === 'paused' ? t`Resume` : t`Pause`}
            </Button>
            <Button
              size='sm'
              variant='outline'
              disabled={controlAudio.isPending}
              onClick={() =>
                controlAudio.mutate({
                  sessionId,
                  expectedRevision: sharedAudio.revision,
                  action: 'stop',
                })
              }>
              <Square aria-hidden='true' className='size-4' />
              {t`Stop`}
            </Button>
          </>
        )}
      </div>
    ) : null;

  return (
    <>
      {visible && (
        <div className='pointer-events-none absolute inset-0 z-40 grid place-items-center p-4'>
          <section
            aria-label={t`GM presentation`}
            aria-live='polite'
            className='pointer-events-auto relative max-h-[80dvh] w-full max-w-3xl overflow-auto rounded-folio-panel border-y-4 border-folio-rule bg-folio-paper px-3 pt-12 pb-6 text-center text-folio-ink shadow-2xl sm:px-10'>
            <Button
              aria-label={t`Dismiss presentation for me`}
              className='absolute top-2 right-2'
              size='icon'
              variant='ghost'
              onClick={() =>
                setDismissed({ id: visual.id, revision: visual.revision })
              }>
              <X aria-hidden='true' className='size-4' />
            </Button>
            {visual.kind === 'text' ? (
              <p className='mx-auto max-w-[60ch] font-folio-display text-xl leading-relaxed whitespace-pre-wrap sm:text-2xl'>
                {visual.textBody}
              </p>
            ) : imageFailed ? (
              <div role='alert' className='grid justify-items-center gap-3'>
                <p>{t`Picture could not be loaded.`}</p>
                <Button
                  variant='outline'
                  onClick={() => {
                    setFailedImageKey(null);
                    void query.refetch();
                  }}>{t`Retry`}</Button>
              </div>
            ) : (
              <figure className='grid justify-items-center gap-4'>
                {visual.kind === 'image' &&
                visual.images &&
                visual.images.length > 1 ? (
                  <Carousel opts={{ loop: true }} setApi={setCarouselApi}>
                    <CarouselContent>
                      {visual.images.map((url, i) => (
                        <CarouselItem key={i}>
                          <img
                            alt={visual.altText ?? ''}
                            className='mx-auto max-h-[75dvh] max-w-full object-contain'
                            src={url ?? undefined}
                            onError={() =>
                              mediaError('visual', visual.id, visual.revision)
                            }
                          />
                        </CarouselItem>
                      ))}
                    </CarouselContent>
                    <CarouselPrevious className='left-2' />
                    <CarouselNext className='right-2' />
                  </Carousel>
                ) : (
                  <img
                    alt={visual.altText ?? ''}
                    className='mx-auto max-h-[60dvh] max-w-full object-contain'
                    src={visual.url ?? undefined}
                    onError={() =>
                      mediaError('visual', visual.id, visual.revision)
                    }
                  />
                )}
                {visual.altText && (
                  <figcaption className='max-w-[60ch] font-folio-display text-lg leading-relaxed whitespace-pre-wrap'>
                    {visual.altText}
                  </figcaption>
                )}
                {visual.kind === 'image' &&
                  visual.images &&
                  visual.images.length > 1 && (
                    <span className='text-sm text-folio-ink tabular-nums'>
                      {visual.imageIndex + 1}/{visual.images.length}
                    </span>
                  )}
              </figure>
            )}
          </section>
        </div>
      )}
      {audio && (
        <div className={panelClass}>
          <audio
            ref={audioRef}
            preload='metadata'
            src={audio.url}
            onEnded={() => setAudioFinished(true)}
            onError={() => mediaError('audio', audio.id, audio.revision)}
          />
          {audioFailed ? (
            <>
              <span role='alert'>{t`Audio could not be loaded.`}</span>
              <Button
                size='sm'
                variant='outline'
                onClick={() => {
                  setAudioFailed(false);
                  void query.refetch();
                }}>{t`Retry`}</Button>
            </>
          ) : audioFinished ? (
            <span role='status'>{t`Audio finished`}</span>
          ) : !soundEnabled || audioBlocked ? (
            <Button size='sm' onClick={enableSound}>
              {audioBlocked ? t`Start audio` : t`Enable session audio`}
            </Button>
          ) : (
            <span role='status'>
              {audio.status === 'paused' ? t`Audio paused` : t`Session audio`}
            </span>
          )}
          <Button
            size='icon'
            variant='ghost'
            aria-label={muted ? t`Unmute session audio` : t`Mute session audio`}
            aria-pressed={muted}
            onClick={() => setMuted((value) => !value)}>
            {muted ? (
              <VolumeX aria-hidden='true' className='size-4' />
            ) : (
              <Volume2 aria-hidden='true' className='size-4' />
            )}
          </Button>
          <input
            aria-label={t`Session audio volume`}
            className='w-24 accent-emerald-500'
            type='range'
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(event) => setVolume(Number(event.target.value))}
          />
        </div>
      )}
    </>
  );
}
