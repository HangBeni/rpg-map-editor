import { definePlugin } from 'nitro';

import { cleanupExpiredSessions } from '@/db/session-cleanup';
import { startPresenceCleanup } from '@/server/presence';

export default definePlugin((nitroApp) => {
  const stopPresenceCleanup = startPresenceCleanup();
  let running: Promise<void> | undefined;
  const cleanup = () => {
    if (running) return running;
    running = cleanupExpiredSessions()
      .then(() => {})
      .catch((error) => {
        console.error('Failed to clean up expired game sessions', error);
      })
      .finally(() => {
        running = undefined;
      });
    return running;
  };

  void cleanup();
  const interval = setInterval(() => {
    void cleanup();
  }, 864_000);
  interval.unref();
  nitroApp.hooks.hook('close', async () => {
    clearInterval(interval);
    stopPresenceCleanup();
    await running;
  });
});
