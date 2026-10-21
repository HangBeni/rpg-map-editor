import type { GmAudioCue } from '@/hooks/use-gm-session-audio';

export type GmAudioStatus = GmAudioCue['status'];

const controlActions: Record<GmAudioStatus, 'force' | 'resume' | 'pause'> = {
  waiting: 'force',
  paused: 'resume',
  playing: 'pause',
};

/** The control action that moves the cue out of its current status. */
export function audioControlAction(status: GmAudioStatus) {
  return controlActions[status];
}
