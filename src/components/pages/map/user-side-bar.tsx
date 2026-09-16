import { useLingui } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { MessageSquareText, Users } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { Accordion } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { MapRole } from '@/db/schemas/enums/validation';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { Note } from '@/db/schemas/note/validation';
import type {
  NoteComposerInput,
  NoteEditPatch,
} from '@/hooks/use-map-editor-actions';
import { cn } from '@/utils';
import type { ParsedCell } from '@/utils/editor-types';

import { EditorSidePanel, SidebarPanel } from './editor-sidebar';
import { EmptyPanelText } from './empty-panel-text';
import { NoteComposer, NoteList } from './note-panel';

function SharedWithList({
  members,
}: {
  members: { id: string; name: string; role: MapRole }[] | undefined;
}) {
  const { t } = useLingui();

  const roleLabels: Record<MapRole, string> = {
    gm: t`GM`,
    owner: t`Owner`,
    player: t`Player`,
    viewer: t`Viewer`,
  };

  if (!members || members.length <= 1) {
    return <EmptyPanelText>{t`No shared users yet.`}</EmptyPanelText>;
  }

  return (
    <ul className='space-y-1'>
      {members.map((member) => (
        <li className='flex items-center justify-between gap-2' key={member.id}>
          <span className='truncate text-sm text-zinc-200'>{member.name}</span>
          <Badge
            variant='secondary'
            className='bg-zinc-700 px-1.5 text-[10px] text-zinc-300'>
            {roleLabels[member.role]}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

export function EditorSidebarContent({
  canCreateNote,
  canManageNotes,
  className,
  map,
  notes,
  onCreateNote,
  onDeleteNote,
  onFocusNote,
  onUpdateNote,
  scrollAreaClassName,
  selectedCell,
  userId,
}: {
  canCreateNote: boolean;
  canManageNotes: boolean;
  className?: string;
  map?: MapWithChunks;
  notes: Note[];
  onCreateNote: (input: NoteComposerInput) => void;
  onDeleteNote: (noteId: string) => void;
  onFocusNote: (note: Note) => void;
  onUpdateNote: (noteId: string, patch: NoteEditPatch) => void;
  scrollAreaClassName?: string;
  selectedCell: ParsedCell | null;
  userId?: string;
}) {
  const { t } = useLingui();
  const { trpc } = useRouteContext({
    from: '/_protected/map/$id',
  });
  const { data: members } = useQuery({
    ...trpc.map.sharedWith.queryOptions(map?.id ?? ''),
    enabled: !!map,
  });
  const sharedCount = Math.max((members?.length ?? 1) - 1, 0);

  const [editingNote, setEditingNote] = useState<Note | null>(null);

  const startEditNote = (note: Note) => setEditingNote(note);

  const cancelEditNote = () => setEditingNote(null);

  const handleSaveNote = (noteId: string, patch: NoteEditPatch) => {
    onUpdateNote(noteId, patch);
    setEditingNote(null);
  };

  const handleDeleteNote = (noteId: string) => {
    onDeleteNote(noteId);
    if (editingNote?.id === noteId) {
      setEditingNote(null);
    }
    toast.success(t`Note deleted`);
  };

  return (
    <div className={cn('flex min-h-0 flex-1 flex-col', className)}>
      <ScrollArea className={cn('min-h-0 flex-1', scrollAreaClassName)}>
        <div className='mt-7 space-y-2 p-2 sm:mt-0'>
          <Accordion
            className='space-y-2'
            defaultValue={['shared-with', 'notes']}
            type='multiple'>
            <SidebarPanel
              count={sharedCount}
              icon={<Users className='size-4' />}
              title={t`Shared with`}
              value='shared-with'>
              <SharedWithList members={members} />
            </SidebarPanel>

            <SidebarPanel
              count={notes.length}
              icon={<MessageSquareText className='size-4' />}
              title={t`Notes`}
              value='notes'>
              <NoteList
                canCreateNote={canCreateNote}
                canManageNotes={canManageNotes}
                members={members}
                notes={notes}
                onDeleteNote={handleDeleteNote}
                onFocusNote={onFocusNote}
                onStartEditNote={startEditNote}
                userId={userId}
              />
            </SidebarPanel>
          </Accordion>
        </div>
      </ScrollArea>
      {canCreateNote ? (
        <NoteComposer
          canManageNotes={canManageNotes}
          editingNote={editingNote}
          key={
            editingNote
              ? `edit-${editingNote.id}`
              : `cell-${selectedCell ? `${selectedCell.x},${selectedCell.y}` : 'none'}`
          }
          onCancelEdit={cancelEditNote}
          onCreateNote={onCreateNote}
          onSaveNote={handleSaveNote}
          selectedCell={selectedCell}
        />
      ) : null}
    </div>
  );
}

export function UserSideBar(
  props: Omit<
    React.ComponentProps<typeof EditorSidebarContent>,
    'className' | 'scrollAreaClassName'
  >
) {
  const { t } = useLingui();

  return (
    <EditorSidePanel
      side='left'
      storageKey='map_editor_left_user_panel_open'
      title={t`Details`}
      widthClassName='w-64'>
      <EditorSidebarContent
        className='h-full'
        scrollAreaClassName='h-[calc(100svh-96px)]'
        {...props}
      />
    </EditorSidePanel>
  );
}
