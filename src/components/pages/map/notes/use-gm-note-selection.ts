import { useEffect, useState } from 'react';

import type { GmHelperNote } from '@/db/schemas/gm-helper-note/validation';
import { getNoteReadingText } from '@/utils/note-markdown';

export function useGmNoteSelection(
  note: GmHelperNote | null,
  editing: boolean
) {
  const [capturedSelection, setSelection] = useState<{
    start: number;
    end: number;
    text: string;
    noteId: string;
    revision: number;
  } | null>(null);
  const selection =
    capturedSelection?.noteId === note?.id &&
    capturedSelection?.revision === note?.revision
      ? capturedSelection
      : null;
  const [textElement, setTextElement] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (editing || note?.kind !== 'text') return;
    const content = textElement;
    if (!content) return;
    const readingText = getNoteReadingText(note.textBody ?? '');
    let selecting = false;
    const capture = () => {
      // Updating the preview changes the centered dialog's height. Wait until
      // the pointer is released so the text cannot move during selection.
      if (selecting) return;
      const selected = window.getSelection();
      if (!selected?.rangeCount) return;
      const range = selected.getRangeAt(0);
      if (!range.intersectsNode(content)) return;
      const bodyRange = document.createRange();
      bodyRange.selectNodeContents(content);
      const excerpt = range.cloneRange();
      // Native selections can use element boundaries or extend past the body.
      // Restrict the excerpt to the note and derive offsets from its text.
      if (excerpt.compareBoundaryPoints(Range.START_TO_START, bodyRange) < 0)
        excerpt.setStart(bodyRange.startContainer, bodyRange.startOffset);
      if (excerpt.compareBoundaryPoints(Range.END_TO_END, bodyRange) > 0)
        excerpt.setEnd(bodyRange.endContainer, bodyRange.endOffset);
      const prefix = bodyRange.cloneRange();
      prefix.setEnd(excerpt.startContainer, excerpt.startOffset);
      const start = prefix.toString().length;
      const text = excerpt.toString();
      setSelection(
        excerpt.collapsed ||
          content.textContent !== readingText ||
          readingText.slice(start, start + text.length) !== text
          ? null
          : {
              start,
              end: start + text.length,
              text,
              noteId: note.id,
              revision: note.revision,
            }
      );
    };
    const startSelection = () => {
      selecting = true;
    };
    const finishSelection = () => {
      if (!selecting) return;
      selecting = false;
      capture();
    };
    content.addEventListener('pointerdown', startSelection);
    document.addEventListener('pointerup', finishSelection, true);
    document.addEventListener('pointercancel', finishSelection, true);
    document.addEventListener('selectionchange', capture);
    return () => {
      content.removeEventListener('pointerdown', startSelection);
      document.removeEventListener('pointerup', finishSelection, true);
      document.removeEventListener('pointercancel', finishSelection, true);
      document.removeEventListener('selectionchange', capture);
    };
  }, [
    editing,
    note?.id,
    note?.kind,
    note?.revision,
    note?.textBody,
    textElement,
  ]);

  return { selection, setSelection, setTextElement };
}
