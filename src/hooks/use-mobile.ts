import * as React from 'react';

export const MOBILE_BREAKPOINT = 1024;

let mediaQuery: MediaQueryList | undefined;

function getMediaQuery() {
  mediaQuery ??= window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
  return mediaQuery;
}

function subscribe(onChange: () => void) {
  getMediaQuery().addEventListener('change', onChange);
  return () => getMediaQuery().removeEventListener('change', onChange);
}

export function useIsMobile() {
  return React.useSyncExternalStore(
    subscribe,
    () => getMediaQuery().matches,
    () => false
  );
}
