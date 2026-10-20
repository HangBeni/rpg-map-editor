import { definePlugin } from 'nitro';

import {
  startCollectionSync,
  stopCollectionSync,
} from '@/server/collection-sync-listener';

export default definePlugin((nitroApp) => {
  startCollectionSync();
  nitroApp.hooks.hook('close', stopCollectionSync);
});
