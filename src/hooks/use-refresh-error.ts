import { useEffect, useMemo, useState } from 'react';

export function createRefreshErrorTracker(report: (error: unknown) => void) {
  let active = true;
  let sequence = 0;
  let latestReset = 0;
  let latestFailure = 0;

  return {
    start: () => {
      active = true;
    },
    stop: () => {
      active = false;
    },
    run: async (reset: boolean, refresh: () => Promise<unknown>) => {
      const attempt = ++sequence;
      try {
        await refresh();
        if (active && reset && attempt > latestReset) {
          latestReset = attempt;
          if (latestFailure <= attempt) report(null);
        }
      } catch (error) {
        if (active && attempt > latestReset && attempt > latestFailure) {
          latestFailure = attempt;
          report(
            error instanceof Error
              ? error
              : new Error('Collection refresh failed')
          );
        }
      }
    },
  };
}

export function useRefreshError(scope: string) {
  const [failure, setFailure] = useState<{ scope: string; error: unknown }>();
  const tracker = useMemo(
    () => createRefreshErrorTracker((error) => setFailure({ scope, error })),
    [scope]
  );
  useEffect(() => {
    tracker.start();
    return tracker.stop;
  }, [tracker]);
  return {
    error: failure?.scope === scope ? failure.error : null,
    track: tracker.run,
  };
}
