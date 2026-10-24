import { useLingui } from '@lingui/react/macro';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import {
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { memo, useEffect, useRef, useState, type RefObject } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from '@/components/ui/carousel';
import { useGmSessionAudio } from '@/hooks/use-gm-session-audio';
import { audioControlAction } from '@/utils/gm-session-audio';

export function GmSessionPresentation({
  mapId,
  sessionId,
  canManage,
}: {
  mapId: string;
  sessionId: string;
  canManage: boolean;
}) {
  const { t } = useLingui();
  const { queryClient, trpc } = useRouteContext({
    from: '/_protected',
  });
  const query = useQuery({
    ...trpc.gmSessionCue.getState.queryOptions({ sessionId }),
    retry: false,
    // Multi-instance deployments can drop the NOTIFY that carries a cue change
    // (fresh/suspended function instances), leaving this stale until the next
    // WebSocket reconnect cycle (minutes on Vercel). Poll so a missed cue
    // converges quickly. The audio sync key ignores URL-only refetches.
    refetchInterval: 15_000,
    // The session screen's subscription invalidates this query on `:gmPresentation`
    // changes, so a window-focus refetch is redundant and made the GM panel reload
    // on every refocus.
  });
  const refresh = async () =>
    await queryClient.invalidateQueries(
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
  const { mutate: reportReady } = useMutation(
    trpc.gmSessionCue.audioReady.mutationOptions({
      onError: (error) => toast.error(error.message),
    })
  );

  const [seekPosition, setSeekPosition] = useState<number | null>(null);
  const [expiredUpdatedAt, setExpiredUpdatedAt] = useState<number | null>(null);
  const [failedImageKey, setFailedImageKey] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<{
    id: string;
    revision: number;
  } | null>(null);
  const [carouselApi, setCarouselApi] = useState<CarouselApi | null>(null);
  const mediaRetries = useRef(new Set<string>());

  const presentation =
    query.isError ||
    expiredUpdatedAt === query.dataUpdatedAt ||
    query.data?.mapId !== mapId
      ? null
      : query.data;
  const visual = presentation?.visual;
  const audio = presentation?.audio ?? null;
  const imageKey = visual
    ? JSON.stringify([
        visual.id,
        visual.revision,
        visual.url,
        visual.imageIndex,
      ])
    : null;
  const imageFailed = imageKey !== null && failedImageKey === imageKey;
  const visible =
    !canManage &&
    visual &&
    !(dismissed?.id === visual.id && dismissed.revision === visual.revision);

  const {
    audioRef,
    loadedUrl,
    duration,
    soundEnabled,
    audioBlocked,
    audioFinished,
    audioFailed,
    muted,
    setMuted,
    volume,
    setVolume,
    enableSound,
    retryAudio,
    audioElementProps,
  } = useGmSessionAudio({
    audio,
    canManage,
    sessionId,
    dataUpdatedAt: query.dataUpdatedAt,
    reportReady,
    controlAudio,
    refresh,
    refetch: async () => await query.refetch(),
  });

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

  const mediaError = (id: string, revision: number) => {
    const key = `visual:${id}:${revision}`;
    if (mediaRetries.current.has(key)) {
      setFailedImageKey(imageKey);
      return;
    }
    mediaRetries.current.add(key);
    // Refresh an expired signed URL once; a genuinely broken object gets a retry UI.
    void refresh();
  };

  const panelClass =
    'pxl-panel pointer-events-auto absolute right-3 bottom-24 z-40 flex w-80 max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-1.5 rounded-md border border-border bg-popover p-2 text-sm text-foreground shadow-lg';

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

  const audioCopy = {
    waiting: {
      status: t`Waiting for listeners`,
      action: t`Force start`,
      player: t`Ready for session audio`,
    },
    paused: {
      status: t`Player audio paused`,
      action: t`Resume`,
      player: t`Audio paused`,
    },
    playing: {
      status: t`Player audio playing`,
      action: t`Pause`,
      player: t`Session audio`,
    },
  } as const;

  const seek = () => {
    if (seekPosition === null || !audio) return;
    controlAudio.mutate({
      sessionId,
      expectedRevision: audio.revision,
      action: 'seek',
      positionMs: Math.round(seekPosition * 1000),
    });
    setSeekPosition(null);
  };

  const audioStatusPanel = () => {
    if (!audio) return null;
    if (audioFailed)
      return (
        <>
          <span role='alert'>{t`Audio could not be loaded.`}</span>
          <Button size='sm' variant='outline' onClick={retryAudio}>
            {t`Retry`}
          </Button>
        </>
      );
    if (audioFinished) return <span role='status'>{t`Audio finished`}</span>;
    if (!soundEnabled || audioBlocked)
      return (
        <Button
          size='sm'
          onClick={enableSound}
          disabled={loadedUrl !== audio.url}>
          {audioBlocked ? t`Start audio` : t`Enable session audio`}
        </Button>
      );
    if (!canManage)
      return <span role='status'>{audioCopy[audio.status].player}</span>;
    return null;
  };

  const managerControls =
    canManage && (visual || audio) ? (
      <div
        aria-label={t`Player presentation controls`}
        className='flex w-full flex-wrap items-center gap-1.5'>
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
        {audio && (
          <>
            <span>{audioCopy[audio.status].status}</span>
            {audio.status === 'waiting' && (
              <span role='status'>
                {audio.readiness?.ready ?? 0}/{audio.readiness?.total ?? 0}{' '}
                {t`listeners ready`}
              </span>
            )}
            <div className='flex items-center gap-1.5'>
              <Button
                size='sm'
                variant='outline'
                disabled={controlAudio.isPending}
                onClick={() =>
                  controlAudio.mutate({
                    sessionId,
                    expectedRevision: audio.revision,
                    action: audioControlAction(audio.status),
                  })
                }>
                {audio.status === 'playing' ? (
                  <Pause aria-hidden='true' className='size-4' />
                ) : (
                  <Play aria-hidden='true' className='size-4' />
                )}
                {audioCopy[audio.status].action}
              </Button>
              <Button
                size='sm'
                variant='outline'
                disabled={controlAudio.isPending}
                onClick={() =>
                  controlAudio.mutate({
                    sessionId,
                    expectedRevision: audio.revision,
                    action: 'restart',
                  })
                }
                aria-label={t`Restart`}
                title={t`Restart`}>
                <RotateCcw aria-hidden='true' className='size-4' />
              </Button>
              <Button
                size='sm'
                variant='outline'
                disabled={controlAudio.isPending}
                onClick={() =>
                  controlAudio.mutate({
                    sessionId,
                    expectedRevision: audio.revision,
                    action: 'stop',
                  })
                }
                aria-label={t`Stop`}
                title={t`Stop`}>
                <Square aria-hidden='true' className='size-4' />
              </Button>
            </div>
            <AudioSeekSlider
              key={audio.url}
              max={duration || 1}
              disabled={
                !duration || loadedUrl !== audio.url || controlAudio.isPending
              }
              revision={audio.revision}
              seekPosition={seekPosition}
              onSeekChange={setSeekPosition}
              onSeekCommit={seek}
              audioRef={audioRef}
            />
          </>
        )}
      </div>
    ) : null;

  return (
    <>
      {!audio && managerControls && (
        <div className={panelClass}>{managerControls}</div>
      )}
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
                              mediaError(visual.id, visual.revision)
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
                    onError={() => mediaError(visual.id, visual.revision)}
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
          {managerControls}
          <audio
            ref={audioRef}
            preload='auto'
            src={audio.url}
            {...audioElementProps}
          />
          {audioStatusPanel()}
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

// Memoized so parent re-renders (e.g. the GM stepping an image) don't
// re-render the slider. It tracks the audio element's timeupdate itself,
// so the 1Hz progress updates stay inside this leaf component.
const AudioSeekSlider = memo(
  function AudioSeekSlider({
    max,
    disabled,
    seekPosition,
    onSeekChange,
    onSeekCommit,
    audioRef,
  }: {
    max: number;
    disabled: boolean;
    revision: number;
    seekPosition: number | null;
    onSeekChange: (value: number) => void;
    onSeekCommit: () => void;
    audioRef: RefObject<HTMLAudioElement | null>;
  }) {
    const { t } = useLingui();
    const [time, setTime] = useState(0);
    useEffect(() => {
      const element = audioRef.current;
      if (!element) return;
      const update = () => setTime(Math.round(element.currentTime));
      update();
      element.addEventListener('timeupdate', update);
      return () => element.removeEventListener('timeupdate', update);
    }, [audioRef]);
    const value = seekPosition ?? Math.min(time, max);
    return (
      <label className='order-last flex w-full items-center gap-2'>
        <span className='sr-only'>{t`Playback position`}</span>
        <input
          type='range'
          className='min-w-0 flex-1'
          min={0}
          max={max}
          step={1}
          disabled={disabled}
          value={value}
          onChange={(event) => onSeekChange(Number(event.target.value))}
          onPointerUp={onSeekCommit}
          onKeyUp={onSeekCommit}
          onBlur={onSeekCommit}
        />
        <span className='tabular-nums'>
          {Math.floor(seekPosition ?? time)} / {Math.floor(max)} s
        </span>
      </label>
    );
  },
  (a, b) =>
    a.max === b.max &&
    a.disabled === b.disabled &&
    a.revision === b.revision &&
    a.seekPosition === b.seekPosition
);
