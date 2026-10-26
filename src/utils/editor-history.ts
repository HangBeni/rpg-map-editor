import { useCallback, useRef, useState } from 'react';

export type EditorCommand = {
  id: string;
  redo: () => void | Promise<void>;
  undo: () => void | Promise<void>;
};

const HISTORY_LIMIT = 100;

export function useEditorHistory() {
  const pastRef = useRef<EditorCommand[]>([]);
  const futureRef = useRef<EditorCommand[]>([]);
  const queuedRef = useRef<EditorCommand[]>([]);
  const busyRef = useRef(false);
  const [canRedo, setCanRedo] = useState(false);
  const [canUndo, setCanUndo] = useState(false);

  const syncFlags = useCallback(() => {
    setCanUndo(pastRef.current.length > 0);
    setCanRedo(futureRef.current.length > 0);
  }, []);

  const record = useCallback(
    (command: EditorCommand) => {
      if (busyRef.current) {
        queuedRef.current.push(command);
        return;
      }
      pastRef.current = [...pastRef.current, command].slice(-HISTORY_LIMIT);
      futureRef.current = [];
      syncFlags();
    },
    [syncFlags]
  );

  const finishAsync = useCallback(
    (
      direction: 'redo' | 'undo',
      command: EditorCommand,
      succeeded: boolean
    ) => {
      if (succeeded) {
        if (direction === 'undo') {
          pastRef.current = pastRef.current.slice(0, -1);
          futureRef.current = [...futureRef.current, command];
        } else {
          futureRef.current = futureRef.current.slice(0, -1);
          pastRef.current = [...pastRef.current, command].slice(-HISTORY_LIMIT);
        }
      }
      busyRef.current = false;
      if (queuedRef.current.length) {
        pastRef.current = [
          ...pastRef.current,
          ...queuedRef.current.splice(0),
        ].slice(-HISTORY_LIMIT);
        futureRef.current = [];
      }
      syncFlags();
    },
    [syncFlags]
  );

  const undo = useCallback(() => {
    if (busyRef.current) return;
    const command = pastRef.current.at(-1);
    if (!command) return;
    try {
      const result = command.undo();
      if (result instanceof Promise) {
        busyRef.current = true;
        void result.then(
          () => finishAsync('undo', command, true),
          () => finishAsync('undo', command, false)
        );
      } else {
        finishAsync('undo', command, true);
      }
    } catch {
      finishAsync('undo', command, false);
    }
  }, [finishAsync]);

  const redo = useCallback(() => {
    if (busyRef.current) return;
    const command = futureRef.current.at(-1);
    if (!command) return;
    try {
      const result = command.redo();
      if (result instanceof Promise) {
        busyRef.current = true;
        void result.then(
          () => finishAsync('redo', command, true),
          () => finishAsync('redo', command, false)
        );
      } else {
        finishAsync('redo', command, true);
      }
    } catch {
      finishAsync('redo', command, false);
    }
  }, [finishAsync]);

  return { canRedo, canUndo, record, redo, undo };
}
