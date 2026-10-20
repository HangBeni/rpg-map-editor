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
import { useCallback, useEffect, useRef, useState } from 'react';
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
import { getAudioPeerId } from '@/utils/audio-peer';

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
    // Driven by the session screen's subscription (which invalidates this query on
    // `:gmPresentation` changes), so a window-focus refetch is redundant and made the
    // GM panel reload on every refocus.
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
  const { mutate: reportReady } = useMutation(
    trpc.gmSessionCue.audioReady.mutationOptions({
      onError: (error) => toast.error(error.message),
    })
  );
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [playbackTime, setPlaybackTime] = useState(0);
  const [seekPosition, setSeekPosition] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const automaticStart = useRef<string | null>(null);
  const mediaRetries = useRef(new Set<string>());
  const [expiredUpdatedAt, setExpiredUpdatedAt] = useState<number | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(canManage);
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
  const audio = sharedAudio;
  const visible =
    !canManage &&
    visual &&
    !(dismissed?.id === visual.id && dismissed.revision === visual.revision);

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
      if (audio.status !== 'playing' || !start) return;
      void element.play().then(
        () => setAudioBlocked(false),
        () => setAudioBlocked(true)
      );
    },
    [audio, query.dataUpdatedAt]
  );

  useEffect(() => {
    const element = audioRef.current;
    if (!element || !audio) {
      setSoundEnabled(canManage);
      setLoadedUrl(null);
      return;
    }
    setAudioFailed(false);
    setAudioBlocked(false);
    const loaded = () => synchronizeAudio(soundEnabled);
    element.addEventListener('loadedmetadata', loaded);
    synchronizeAudio(soundEnabled);
    return () => {
      element.removeEventListener('loadedmetadata', loaded);
      element.pause();
    };
  }, [audio, soundEnabled, synchronizeAudio, canManage]);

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
    const element = audioRef.current;
    if (!element || !audio) return;
    if (audio.status === 'playing') {
      setSoundEnabled(true);
      synchronizeAudio(true);
      return;
    }
    // Unlock this media element during the user's gesture without starting the cue audibly.
    element.volume = 0;
    void element.play().then(
      () => {
        element.pause();
        element.currentTime = audio.positionMs / 1000;
        element.volume = volume;
        setAudioBlocked(false);
        setSoundEnabled(true);
      },
      () => {
        element.volume = volume;
        setAudioBlocked(true);
      }
    );
  };
  useEffect(() => {
    const clientId = getAudioPeerId();
    if (
      !canManage &&
      clientId &&
      audio?.status === 'waiting' &&
      soundEnabled &&
      !audioBlocked &&
      !audioFailed &&
      loadedUrl === audio.url
    )
      reportReady({ sessionId, clientId, expectedRevision: audio.revision });
  }, [
    audio?.status,
    audio?.revision,
    audio?.url,
    query.dataUpdatedAt,
    soundEnabled,
    audioBlocked,
    audioFailed,
    loadedUrl,
    reportReady,
    canManage,
    sessionId,
  ]);

  const { mutate: sendAudioControl, isPending: audioControlPending } =
    controlAudio;
  useEffect(() => {
    if (
      !canManage ||
      audio?.status !== 'waiting' ||
      !audio.readiness ||
      audio.readiness.ready !== audio.readiness.total ||
      audioControlPending
    )
      return;
    const attempt = JSON.stringify([audio.id, audio.revision, audio.readiness]);
    if (automaticStart.current === attempt) return;
    automaticStart.current = attempt;
    sendAudioControl({
      sessionId,
      expectedRevision: audio.revision,
      action: 'start',
    });
  }, [
    canManage,
    audio?.id,
    audio?.revision,
    audio?.status,
    audio?.readiness,
    audioControlPending,
    sendAudioControl,
    sessionId,
  ]);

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

  const managerControls =
    canManage && (visual || sharedAudio) ? (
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
        {sharedAudio && (
          <>
            <span>
              {sharedAudio.status === 'waiting'
                ? t`Waiting for listeners`
                : sharedAudio.status === 'paused'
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
                  action:
                    sharedAudio.status === 'waiting'
                      ? 'force'
                      : sharedAudio.status === 'paused'
                        ? 'resume'
                        : 'pause',
                })
              }>
              {sharedAudio.status === 'paused' ||
              sharedAudio.status === 'waiting' ? (
                <Play aria-hidden='true' className='size-4' />
              ) : (
                <Pause aria-hidden='true' className='size-4' />
              )}
              {sharedAudio.status === 'waiting'
                ? t`Force start`
                : sharedAudio.status === 'paused'
                  ? t`Resume`
                  : t`Pause`}
            </Button>
            {sharedAudio.status === 'waiting' && (
              <span role='status'>
                {sharedAudio.readiness?.ready ?? 0}/
                {sharedAudio.readiness?.total ?? 0} {t`listeners ready`}
              </span>
            )}
            <Button
              size='sm'
              variant='outline'
              disabled={controlAudio.isPending}
              onClick={() =>
                controlAudio.mutate({
                  sessionId,
                  expectedRevision: sharedAudio.revision,
                  action: 'restart',
                })
              }
              aria-label={t`Restart`}
              title={t`Restart`}>
              <RotateCcw aria-hidden='true' className='size-4' />
            </Button>
            <label className='order-last flex w-full items-center gap-2'>
              <span className='sr-only'>{t`Playback position`}</span>
              <input
                type='range'
                className='min-w-0 flex-1'
                min={0}
                max={duration || 1}
                step={1}
                disabled={
                  !duration ||
                  loadedUrl !== sharedAudio.url ||
                  controlAudio.isPending
                }
                value={seekPosition ?? Math.min(playbackTime, duration || 1)}
                onChange={(event) =>
                  setSeekPosition(Number(event.target.value))
                }
                onPointerUp={seek}
                onKeyUp={seek}
                onBlur={seek}
              />
              <span className='tabular-nums'>
                {Math.floor(seekPosition ?? playbackTime)} /{' '}
                {Math.floor(duration)} s
              </span>
            </label>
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
              }
              aria-label={t`Stop`}
              title={t`Stop`}>
              <Square aria-hidden='true' className='size-4' />
            </Button>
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
          {managerControls}
          <audio
            ref={audioRef}
            preload='auto'
            src={audio.url}
            onCanPlay={() => setLoadedUrl(audio.url)}
            onLoadedMetadata={(event) =>
              setDuration(
                Number.isFinite(event.currentTarget.duration)
                  ? event.currentTarget.duration
                  : 0
              )
            }
            onTimeUpdate={(event) =>
              setPlaybackTime(event.currentTarget.currentTime)
            }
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
            <Button
              size='sm'
              onClick={enableSound}
              disabled={loadedUrl !== audio.url}>
              {audioBlocked ? t`Start audio` : t`Enable session audio`}
            </Button>
          ) : !canManage ? (
            <span role='status'>
              {audio.status === 'waiting'
                ? t`Ready for session audio`
                : audio.status === 'paused'
                  ? t`Audio paused`
                  : t`Session audio`}
            </span>
          ) : null}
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
