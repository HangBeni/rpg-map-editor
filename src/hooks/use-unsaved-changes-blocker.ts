import { useBlocker } from '@tanstack/react-router';
import { useCallback, useState } from 'react';

/**
 * Guards a dialog that has unsaved changes. `shouldBlock` is read live at
 * decision time (pass e.g. `() => form.state.isDirty`) so resets applied in
 * the same tick as a programmatic navigation are honored. Blocks route
 * navigation and before-unload, and routes close requests through a
 * BlockerDialog. Render a BlockerDialog with `blockerOpen`,
 * `onCancel={cancel}` and `onProceed={confirm}`.
 *
 * `requestClose(action?)` runs `action` (or `onClose`) directly when
 * `shouldBlock()` is false, otherwise opens the blocker; `confirm` runs the
 * pending action or proceeds with a blocked navigation.
 */
export function useUnsavedChangesBlocker(
  shouldBlock: () => boolean,
  onClose: () => void
) {
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const { proceed, reset, status } = useBlocker({
    shouldBlockFn: shouldBlock,
    enableBeforeUnload: shouldBlock,
    withResolver: true,
  });

  const requestClose = useCallback(
    (action?: unknown) => {
      // Call sites may be wired straight to onClick, which passes an event.
      const close =
        typeof action === 'function' ? (action as () => void) : onClose;
      if (pendingAction) return;
      if (shouldBlock()) {
        setPendingAction(close);
        return;
      }
      close();
    },
    [onClose, pendingAction, shouldBlock]
  );

  const cancel = useCallback(() => {
    if (status === 'blocked') reset?.();
    setPendingAction(null);
  }, [reset, status]);

  const confirm = useCallback(() => {
    if (status === 'blocked') {
      proceed?.();
      return;
    }
    const action = pendingAction;
    setPendingAction(null);
    action?.();
  }, [pendingAction, proceed, status]);

  return {
    blockerOpen: pendingAction !== null || status === 'blocked',
    requestClose,
    cancel,
    confirm,
  };
}
