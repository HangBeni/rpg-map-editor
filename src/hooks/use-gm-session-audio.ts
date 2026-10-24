import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';
import type { SyntheticEvent } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { AppRouter } from '@/trpc/routers';
import { getAudioPeerId } from '@/utils/audio-peer';

export type GmSessionCueState =
  inferRouterOutputs<AppRouter>['gmSessionCue']['getState'];
export type GmAudioCue = NonNullable<GmSessionCueState['audio']>;
type AudioReadyInput =
  inferRouterInputs<AppRouter>['gmSessionCue']['audioReady'];
type AudioControlInput =
  inferRouterInputs<AppRouter>['gmSessionCue']['controlAudio'];

/**
 * Owns the session audio element: keeps it in sync with the server cue,
 * reports player readiness, auto-starts the cue for the GM, and exposes
 * the playback state the presentation panel renders.
 */
export function useGmSessionAudio({
  audio,
  canManage,
  sessionId,
  dataUpdatedAt,
  reportReady,
  controlAudio,
  refresh,
  refetch,
}: {
  audio: GmAudioCue | null;
  canManage: boolean;
  sessionId: string;
  dataUpdatedAt: number;
  reportReady: (input: AudioReadyInput) => void;
  controlAudio: {
    isPending: boolean;
    mutate: (input: AudioControlInput) => void;
  };
  refresh: () => void;
  refetch: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const mediaRetries = useRef(new Set<string>());
  const automaticStart = useRef<string | null>(null);
  // positionMs is a clock-derived sample that changes on every refetch, so it
  // must not trigger a re-sync; revision only changes on real cue writes.
  const lastSyncKey = useRef<string | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(canManage);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [audioFinished, setAudioFinished] = useState(false);
  const [audioFailed, setAudioFailed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const { mutate: sendAudioControl, isPending: audioControlPending } =
    controlAudio;

  // The query samples playback position on the database clock. Add only the
  // time elapsed since this browser received that sample, avoiding clock skew.
  const synchronizeAudio = useCallback(
    (start: boolean) => {
      const element = audioRef.current;
      if (!element || !audio || element.readyState < 1) return;
      element.pause();
      const elapsed =
        audio.status === 'playing'
          ? Math.max(0, Date.now() - dataUpdatedAt)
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
    [audio, dataUpdatedAt]
  );

  // Re-sync only when the cue itself changes (or sound is toggled), not on
  // every refetch: pausing and seeking live playback on unrelated updates
  // (e.g. the GM stepping an image) causes audible lag and tearing. The URL is a
  // delivery detail (re-signed per server instance) and is excluded so a
  // URL-only change does not re-sync playback.
  const syncKey = audio
    ? `${audio.id}:${audio.revision}:${audio.status}:${soundEnabled ? 1 : 0}`
    : null;

  useEffect(() => {
    const element = audioRef.current;
    if (!element || !audio) {
      lastSyncKey.current = null;
      element?.pause();
      setSoundEnabled(canManage);
      setLoadedUrl(null);
      return;
    }
    const changed = lastSyncKey.current !== syncKey;
    lastSyncKey.current = syncKey;
    if (changed) {
      setAudioFailed(false);
      setAudioBlocked(false);
      synchronizeAudio(soundEnabled);
    }
    const loaded = () => synchronizeAudio(soundEnabled);
    element.addEventListener('loadedmetadata', loaded);
    return () => element.removeEventListener('loadedmetadata', loaded);
  }, [audio, syncKey, soundEnabled, synchronizeAudio, canManage]);

  useEffect(() => {
    const element = audioRef.current;
    if (element) {
      element.muted = muted;
      element.volume = volume;
    }
  }, [audio?.id, audio?.url, muted, volume]);

  // While the cue waits, players report readiness and the GM starts it once
  // every listener is ready.
  useEffect(() => {
    if (!audio || audio.status !== 'waiting') return;
    if (!canManage) {
      const clientId = getAudioPeerId();
      if (
        clientId &&
        soundEnabled &&
        !audioBlocked &&
        !audioFailed &&
        loadedUrl === audio.url
      )
        reportReady({ sessionId, clientId, expectedRevision: audio.revision });
      return;
    }
    if (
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
    audio,
    dataUpdatedAt,
    soundEnabled,
    audioBlocked,
    audioFailed,
    loadedUrl,
    reportReady,
    sendAudioControl,
    audioControlPending,
    canManage,
    sessionId,
  ]);

  const onAudioError = () => {
    if (!audio) return;
    const key = `audio:${audio.id}:${audio.revision}`;
    if (mediaRetries.current.has(key)) {
      setAudioFailed(true);
      return;
    }
    mediaRetries.current.add(key);
    // Refresh an expired signed URL once; a genuinely broken object gets a retry UI.
    refresh();
  };

  const retryAudio = () => {
    setAudioFailed(false);
    refetch();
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

  const audioElementProps = {
    onCanPlay: () => audio && setLoadedUrl(audio.url),
    onLoadedMetadata: (event: SyntheticEvent<HTMLAudioElement>) =>
      setDuration(
        Number.isFinite(event.currentTarget.duration)
          ? event.currentTarget.duration
          : 0
      ),
    onEnded: () => setAudioFinished(true),
    onError: onAudioError,
  };

  return {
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
  };
}
