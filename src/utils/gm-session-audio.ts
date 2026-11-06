import type { gmSessionCue } from '@/db/schemas/gm-session-cue';

export type GmAudioStatus = Exclude<
  (typeof gmSessionCue.$inferSelect)['status'],
  'cleared'
>;

const controlActions: Record<GmAudioStatus, 'force' | 'resume' | 'pause'> = {
  waiting: 'force',
  paused: 'resume',
  playing: 'pause',
};

/** The control action that moves the cue out of its current status. */
export function audioControlAction(status: GmAudioStatus) {
  return controlActions[status];
}
