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

export function audioControlAction(status: GmAudioStatus) {
  return controlActions[status];
}
