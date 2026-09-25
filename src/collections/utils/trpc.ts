import type { CollectionConfig } from '@tanstack/db';

/**
 * Build the TanStack DB options that keep a collection equal to its
 * authorized tRPC list.
 *
 * The returned `sync` function does a full-list refresh: on every channel
 * event it calls `list`, truncates the collection, and re-writes all rows.
 * Refreshes are queued so a slow response never overwrites a newer one.
 * Errors only mark the collection as failed before the first successful
 * load, so a transient failure never blanks an already-rendered map.
 *
 * @param id Unique collection id, scoped per user and map where relevant,
 *        so different users/maps never share a collection instance.
 * @param getKey Stable row key used by TanStack DB to track individual rows.
 * @param list tRPC list query that returns the rows the caller may see.
 *        Authorization is enforced server-side on every refresh.
 * @param listen Opens the change subscription and returns its unsubscribe.
 * @returns The `id`, `getKey`, and `sync` fields for `createCollection`.
 */
export function trpcCollectionOptions<T extends object>({
  id,
  getKey,
  list,
  listen,
}: {
  id: string;
  getKey: (row: T) => string;
  list: () => Promise<T[]>;
  listen: (refresh: () => void) => { unsubscribe: () => void };
}): Pick<CollectionConfig<T, string>, 'id' | 'getKey' | 'sync'> {
  return {
    id,
    getKey,
    sync: {
      sync({ begin, truncate, write, commit, markReady, markError }) {
        let active = true;
        let ready = false;
        let pending = Promise.resolve();

        // Queue refreshes so a slow response never overwrites a newer one.
        const refresh = () => {
          pending = pending.then(async () => {
            if (!active) return;
            try {
              const rows = await list();
              if (!active) return;
              begin();
              truncate();
              for (const row of rows) write({ type: 'insert', value: row });
              await commit();
              markReady();
              ready = true;
            } catch (error) {
              if (active && !ready) markError(error);
            }
          });
        };

        const subscription = listen(refresh);
        refresh();
        return () => {
          active = false;
          subscription.unsubscribe();
        };
      },
    },
  };
}
