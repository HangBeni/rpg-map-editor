import { describe, expect, test } from 'bun:test';

import { createRowRefresh } from '@/collections/utils/refresh-rows';
import { MAX_KEYED_REFRESH_IDS } from '@/utils/refetch-channels';

type Row = { id: string; value: number };

function fixture(getRows: (keys: string[]) => Promise<Row[]>) {
  const rows = new Map<string, Row>([
    ['a', { id: 'a', value: 1 }],
    ['b', { id: 'b', value: 1 }],
    ['unrelated', { id: 'unrelated', value: 1 }],
  ]);
  const errors: unknown[] = [];
  let batches = 0;
  let snapshots = 0;
  const collection = {
    status: 'ready',
    preload: async () => {},
    base: rows,
    utils: {
      refetch: async () => {
        snapshots++;
        return [];
      },
      writeUpsert: async (updates: Partial<Row> | Partial<Row>[]) => {
        for (const row of Array.isArray(updates) ? updates : [updates])
          rows.set(row.id!, row as Row);
      },
      writeDelete: async (keys: string | string[]) => {
        for (const key of Array.isArray(keys) ? keys : [keys]) rows.delete(key);
      },
      writeBatch: async (write: () => void) => {
        batches++;
        write();
      },
    },
  };
  return {
    collection,
    rows,
    errors,
    batches: () => batches,
    snapshots: () => snapshots,
    ...createRowRefresh<Row>(collection, getRows, (error) =>
      errors.push(error)
    ),
  };
}

describe('collection reconciliation', () => {
  test('coalesces row events and removes rows omitted by the authorized read', async () => {
    const requests: string[][] = [];
    const state = fixture(async (keys) => {
      requests.push(keys);
      return [{ id: 'a', value: 2 }];
    });

    await Promise.all([
      state.refresh('a'),
      state.refresh('b'),
      state.refresh('a'),
    ]);

    expect(requests).toEqual([['a', 'b']]);
    expect(state.rows.get('a')?.value).toBe(2);
    expect(state.rows.has('b')).toBe(false);
    expect(state.rows.has('unrelated')).toBe(true);
    expect(state.batches()).toBe(1);
  });

  test('uses a snapshot when a burst exceeds the keyed endpoint limit', async () => {
    const requests: string[][] = [];
    const state = fixture(async (keys) => {
      requests.push(keys);
      return [];
    });
    await Promise.all(
      Array.from({ length: MAX_KEYED_REFRESH_IDS + 1 }, (_, index) =>
        state.refresh(`key-${index}`)
      )
    );
    expect(state.snapshots()).toBe(1);
    expect(requests).toEqual([]);
  });

  test('keeps a batch at the keyed endpoint limit as a row refresh', async () => {
    const requests: string[][] = [];
    const state = fixture(async (keys) => {
      requests.push(keys);
      return [];
    });
    await Promise.all(
      Array.from({ length: MAX_KEYED_REFRESH_IDS }, (_, index) =>
        state.refresh(`key-${index}`)
      )
    );
    expect(state.snapshots()).toBe(0);
    expect(requests[0]).toHaveLength(MAX_KEYED_REFRESH_IDS);
  });

  test('refreshes keys that arrive while a snapshot is in flight', async () => {
    const started = Promise.withResolvers<void>();
    const finishSnapshot = Promise.withResolvers<void>();
    const requests: string[][] = [];
    const state = fixture(async (keys) => {
      requests.push(keys);
      return [{ id: 'a', value: 3 }];
    });
    state.collection.utils.refetch = async () => {
      started.resolve();
      await finishSnapshot.promise;
      state.rows.set('a', { id: 'a', value: 2 });
      return [];
    };
    const snapshot = state.refresh();
    await started.promise;
    const update = state.refresh('a');
    finishSnapshot.resolve();
    await Promise.all([snapshot, update]);
    expect(requests).toEqual([['a']]);
    expect(state.rows.get('a')?.value).toBe(3);
  });

  test('confirms a group with one read and applies a later snapshot last', async () => {
    const started = Promise.withResolvers<void>();
    const response = Promise.withResolvers<Row[]>();
    const requests: string[][] = [];
    const state = fixture(async (keys) => {
      requests.push(keys);
      started.resolve();
      return response.promise;
    });
    state.collection.utils.refetch = async () => {
      state.rows.set('a', { id: 'a', value: 3 });
      return [];
    };

    const confirmation = state.confirm(['a', 'b']);
    await started.promise;
    const snapshot = state.refresh();
    response.resolve([
      { id: 'a', value: 2 },
      { id: 'b', value: 2 },
    ]);
    await Promise.all([confirmation, snapshot]);

    expect(requests).toEqual([['a', 'b']]);
    expect(state.rows.get('a')?.value).toBe(3);
  });

  test('falls back to a snapshot and reports a failed confirmation', async () => {
    const error = new Error('Server unavailable');
    const state = fixture(async () => {
      throw error;
    });
    await state.confirm('a');
    expect(state.snapshots()).toBe(1);
    expect(state.errors.at(-1)).toBeNull();

    state.collection.utils.refetch = async () => {
      throw error;
    };
    // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
    await expect(state.confirm('a')).rejects.toThrow('Server unavailable');
    expect(state.errors.at(-1)).toBe(error);
  });

  test('does not apply an in-flight response after collection cleanup', async () => {
    const started = Promise.withResolvers<void>();
    const response = Promise.withResolvers<Row[]>();
    const state = fixture(async () => {
      started.resolve();
      return response.promise;
    });
    const confirmation = state.confirm('a');
    await started.promise;
    state.collection.status = 'cleaned-up';
    response.resolve([{ id: 'a', value: 2 }]);
    await confirmation;
    expect(state.rows.get('a')?.value).toBe(1);
    expect(state.batches()).toBe(0);
  });

  test('retries queued row events after a failed refresh', async () => {
    let fail = true;
    const state = fixture(async () => {
      if (fail) throw new Error('read failed');
      return [{ id: 'a', value: 4 }];
    });
    state.collection.utils.refetch = async () => {
      throw new Error('snapshot failed');
    };
    // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
    await expect(state.refresh('a')).rejects.toThrow('snapshot failed');
    fail = false;
    await state.refresh('a');
    expect(state.rows.get('a')?.value).toBe(4);
    expect(state.errors.at(-1)).toBeNull();
  });
});
