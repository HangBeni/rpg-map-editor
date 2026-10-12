import { useMemo, type ComponentProps } from 'react';

import { cn } from '@/utils';
import { renderNoteMarkdown } from '@/utils/note-markdown';

export function NoteMarkdown({
  source,
  noteId,
  className,
  ...props
}: Omit<ComponentProps<'div'>, 'children'> & {
  source: string;
  noteId: string;
}) {
  const content = useMemo(
    () => renderNoteMarkdown(source, `note-${noteId}-`),
    [source, noteId]
  );
  return (
    <div className={cn('note-markdown min-w-0', className)} {...props}>
      {content}
    </div>
  );
}
