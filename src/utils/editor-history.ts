import { useCallback, useRef, useState } from 'react';

export type EditorCommand = {
  id: string;
  redo: () => void;
  undo: () => void;
};

const HISTORY_LIMIT = 100;

export function useEditorHistory() {
  const pastRef = useRef<EditorCommand[]>([]);
  const futureRef = useRef<EditorCommand[]>([]);
  const [canRedo, setCanRedo] = useState(false);
  const [canUndo, setCanUndo] = useState(false);

  const syncFlags = useCallback(() => {
    setCanUndo(pastRef.current.length > 0);
    setCanRedo(futureRef.current.length > 0);
  }, []);

  const record = useCallback(
    (command: EditorCommand) => {
      pastRef.current = [...pastRef.current, command].slice(-HISTORY_LIMIT);
      futureRef.current = [];
      syncFlags();
    },
    [syncFlags]
  );

  const undo = useCallback(() => {
    const command = pastRef.current.at(-1);
    if (!command) return;
    pastRef.current = pastRef.current.slice(0, -1);
    command.undo();
    futureRef.current = [...futureRef.current, command];
    syncFlags();
  }, [syncFlags]);

  const redo = useCallback(() => {
    const command = futureRef.current.at(-1);
    if (!command) return;
    futureRef.current = futureRef.current.slice(0, -1);
    command.redo();
    pastRef.current = [...pastRef.current, command].slice(-HISTORY_LIMIT);
    syncFlags();
  }, [syncFlags]);

  return {
    canRedo,
    canUndo,
    record,
    redo,
    undo,
  };
}
