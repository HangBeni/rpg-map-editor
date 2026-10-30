import { useLingui } from '@lingui/react/macro';
import { useSelector } from '@tanstack/react-form';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { Eye, Send } from 'lucide-react';
import { useState } from 'react';

import { MultiSelect } from '@/components/multi-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
} from '@/components/ui/dialog';
import { NoteMarkdown } from '@/components/ui/note-markdown';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import type { NoteVisibility } from '@/db/schemas/enums/validation';
import type { Note } from '@/db/schemas/note/validation';
import { useDebounce } from '@/hooks/use-debounce';
import type {
  NoteComposerInput,
  NoteEditPatch,
} from '@/hooks/use-map-editor-actions';
import { cn } from '@/utils';
import type { ParsedCell } from '@/utils/editor-types';
import { useAppForm } from '@/utils/form';
import { getUserDisplayLabel } from '@/utils/name';

import { EmptyPanelText } from '../shared/empty-panel-text';

export function NoteList({
  canCreateNote,
  canManageNotes,
  members,
  notes,
  onDeleteNote,
  onFocusNote,
  onStartEditNote,
  userId,
}: {
  canCreateNote: boolean;
  canManageNotes: boolean;
  members:
    | {
        id: string;
        name: string;
        username?: string | null;
        showName?: boolean;
      }[]
    | undefined;
  notes: Note[];
  onDeleteNote: (noteId: string) => void;
  onFocusNote: (note: Note) => void;
  onStartEditNote: (note: Note) => void;
  userId?: string;
}) {
  const { t } = useLingui();
  const [viewingNote, setViewingNote] = useState<Note | null>(null);

  const visibilityLabels: Record<NoteVisibility, string> = {
    custom: t`Private`,
    gm_only: t`GM only`,
    players: t`Public`,
  };

  const memberNames = new Map(
    (members ?? []).map((member) => [member.id, getUserDisplayLabel(member)])
  );

  if (notes.length === 0) {
    return <EmptyPanelText>{t`No notes yet.`}</EmptyPanelText>;
  }

  const viewingDescription = viewingNote
    ? `(${viewingNote.posX}, ${viewingNote.posY}) · ${visibilityLabels[viewingNote.visibility]}`
    : '';

  return (
    <>
      <ul className='space-y-2'>
        {notes.map((note) => {
          const canEdit =
            canCreateNote && (note.ownerId === userId || canManageNotes);
          const authorName =
            note.ownerId === userId
              ? t`You`
              : (memberNames.get(note.ownerId) ?? t`Unknown user`);

          return (
            <li
              className='group relative rounded-lg border border-border bg-card p-3 transition-colors hover:border-input'
              key={note.id}>
              <NoteMarkdown
                source={note.content.text}
                noteId={note.id}
                className='max-h-20 max-w-10/12 overflow-y-auto text-sm text-foreground'
              />
              <button
                className='mt-2 block w-full min-w-0 text-left hover:text-foreground hover:underline focus-visible:outline-ring'
                aria-label={t`Focus note on map`}
                onClick={() => onFocusNote(note)}
                type='button'>
                <div className='flex items-center gap-1.5 text-[11px] text-muted-foreground'>
                  <span className='truncate'>{authorName}</span>
                  <span className='shrink-0 font-mono'>
                    ({note.posX}, {note.posY})
                  </span>
                </div>
              </button>
              <div className='mt-2.5 flex items-center justify-between gap-2'>
                <Badge
                  variant='secondary'
                  className='shrink-0 bg-muted px-1.5 text-[10px] whitespace-nowrap text-foreground'>
                  {visibilityLabels[note.visibility]}
                </Badge>
                <div className='flex shrink-0 gap-1'>
                  {canEdit && (
                    <>
                      <Button
                        className='h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground'
                        onClick={() => onStartEditNote(note)}
                        size='sm'
                        variant='ghost'>
                        {t`Edit`}
                      </Button>
                      <Button
                        className='h-6 px-2 text-[11px] text-destructive hover:text-destructive'
                        onClick={() => onDeleteNote(note.id)}
                        size='sm'
                        variant='ghost'>
                        {t`Delete`}
                      </Button>
                    </>
                  )}
                </div>
              </div>
              <Button
                className='absolute top-1 right-1 h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground'
                onClick={() => setViewingNote(note)}
                size='sm'
                variant='ghost'>
                <Eye />
              </Button>
            </li>
          );
        })}
      </ul>
      {viewingNote && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setViewingNote(null);
          }}>
          <DialogContent className='max-w-lg'>
            <DialogHeader>
              <DialogDescription>{viewingDescription}</DialogDescription>
            </DialogHeader>
            <NoteMarkdown
              source={viewingNote.content.text}
              noteId={viewingNote.id}
              className='max-h-[60dvh] overflow-y-auto text-sm text-foreground'
            />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

export function NoteComposer({
  canManageNotes,
  editingNote,
  onCancelEdit,
  onCreateNote,
  onSaveNote,
  selectedCell,
}: {
  canManageNotes: boolean;
  editingNote: Note | null;
  onCancelEdit: () => void;
  onCreateNote: (input: NoteComposerInput) => void;
  onSaveNote: (noteId: string, patch: NoteEditPatch) => void;
  selectedCell: ParsedCell | null;
}) {
  const { t } = useLingui();
  const { trpc } = useRouteContext({
    from: '/_protected',
  });

  const [visibilityOpen, setVisibilityOpen] = useState(false);
  const [searchText, setSearchText] = useState('');

  const editingNoteId = editingNote?.id ?? null;

  const form = useAppForm({
    defaultValues: {
      text: editingNote?.content.text ?? '',
      visibility: editingNote?.visibility ?? ('players' as NoteVisibility),
      userIds: editingNote?.visibilityRules.userIds ?? [],
    },
    onSubmit: ({ value }) => {
      const { visibility, userIds } = value;
      const text = value.text;
      if (
        !text.trim() ||
        text.length > 1000 ||
        (!editingNoteId && !selectedCell)
      )
        return;

      if (editingNoteId) {
        onSaveNote(editingNoteId, {
          visibility,
          visibilityRules: {
            userIds: visibility === 'custom' ? userIds : [],
          },
          text,
        });
      } else if (selectedCell) {
        onCreateNote({
          visibility,
          visibilityRules: {
            userIds: visibility === 'custom' ? userIds : [],
          },
          text,
          posX: selectedCell.x,
          posY: selectedCell.y,
        });
      }

      form.reset(
        { ...value, text: '', userIds: [] },
        { keepDefaultValues: true }
      );
      handleVisibilityOpenChange(false);
    },
  });
  const {
    text: noteText,
    visibility: noteVisibility,
    userIds: noteUserIds,
  } = useSelector(form.store, (state) => state.values);

  const showUserPicker = visibilityOpen && noteVisibility === 'custom';
  const debouncedSearch = useDebounce(searchText, 300);

  const handleVisibilityOpenChange = (nextOpen: boolean) => {
    setVisibilityOpen(nextOpen);
    if (!nextOpen) setSearchText('');
  };

  const handleVisibilityChange = (value: NoteVisibility) => {
    form.setFieldValue('visibility', value);
    if (value !== 'custom') setSearchText('');
  };

  const { data: users } = useQuery(
    trpc.user.search.queryOptions(
      debouncedSearch ? { search: debouncedSearch } : {},
      {
        enabled: showUserPicker,
        placeholderData: keepPreviousData,
      }
    )
  );

  const visibilityOptions = [
    { label: t`Public`, ownerGmOnly: false, value: 'players' as const },
    { label: t`Private`, ownerGmOnly: false, value: 'custom' as const },
    { label: t`GM only`, ownerGmOnly: true, value: 'gm_only' as const },
  ];
  const visibleVisibilityOptions = visibilityOptions.filter(
    (option) => !option.ownerGmOnly || canManageNotes
  );

  const userOptions = (users ?? []).map((user) => ({
    label: getUserDisplayLabel(user),
    value: user.id,
  }));

  const canSetVisibility = editingNoteId !== null || selectedCell !== null;
  const canSend =
    noteText.trim() !== '' &&
    noteText.length <= 1000 &&
    (editingNoteId !== null || selectedCell !== null);

  const visibilitySummary =
    noteVisibility === 'custom'
      ? noteUserIds.length > 0
        ? `${t`Private`} · ${noteUserIds.length}`
        : t`Private`
      : (visibilityOptions.find((option) => option.value === noteVisibility)
          ?.label ?? t`Public`);

  return (
    <form.Form form={form} className='space-y-2 border-t border-border p-3'>
      {editingNoteId && (
        <div className='flex items-center justify-between text-[11px] text-muted-foreground'>
          <span>{t`Editing note`}</span>
          <Button
            className='h-5 px-1.5 text-[11px] text-muted-foreground hover:text-foreground'
            onClick={onCancelEdit}
            size='sm'
            type='button'
            variant='ghost'>
            {t`Cancel`}
          </Button>
        </div>
      )}
      <div className='grid gap-1'>
        {selectedCell && (
          <p className='text-foreground-muted text-[11px] italic'>
            ({`${selectedCell.x},${selectedCell.y}`})
          </p>
        )}

        <form.AppField name='text'>
          {({ MarkdownField }) => (
            <MarkdownField
              label={t`Text`}
              className='border-input bg-muted text-sm text-foreground'
              disabled={!canSetVisibility}
              maxLength={1000}
              placeholder={
                editingNoteId
                  ? t`Edit the note text...`
                  : selectedCell
                    ? t`Write a note for this cell...`
                    : t`Select a cell first...`
              }
            />
          )}
        </form.AppField>
      </div>
      <div className='flex items-center gap-2'>
        <Popover
          open={visibilityOpen}
          onOpenChange={handleVisibilityOpenChange}>
          <PopoverTrigger asChild>
            <Button
              className='h-9 flex-1 justify-start gap-2 border-input bg-transparent text-xs text-foreground hover:bg-accent'
              disabled={!canSetVisibility}
              type='button'
              variant='outline'>
              <Eye className='size-3.5 shrink-0 text-muted-foreground' />
              <span className='truncate'>{visibilitySummary}</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align='end'
            side='right'
            className='w-60 space-y-3 border-border bg-popover p-3 text-foreground'>
            <div className='flex rounded-md border border-input p-0.5'>
              {visibleVisibilityOptions.map((option) => (
                <button
                  aria-pressed={noteVisibility === option.value}
                  className={cn(
                    'flex-1 rounded px-2 py-1 text-xs transition-colors',
                    noteVisibility === option.value
                      ? 'bg-accent text-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                  key={option.value}
                  onClick={() => handleVisibilityChange(option.value)}
                  type='button'>
                  {option.label}
                </button>
              ))}
            </div>
            {noteVisibility === 'custom' && (
              <form.AppField name='userIds'>
                {(field) => (
                  <MultiSelect
                    className='border-input bg-background text-foreground'
                    enableSearch
                    maxCount={3}
                    onSearchChange={setSearchText}
                    onValueChange={field.handleChange}
                    options={userOptions}
                    placeholder={t`Share with...`}
                    value={field.state.value}
                  />
                )}
              </form.AppField>
            )}
          </PopoverContent>
        </Popover>
        <form.SubmitButton
          aria-label={editingNoteId ? t`Save note` : t`Send note`}
          className='size-9 shrink-0 bg-primary text-primary-foreground hover:bg-primary/90'
          disabled={!canSend}
          size='icon'>
          <Send className='size-4' />
        </form.SubmitButton>
      </div>
    </form.Form>
  );
}
