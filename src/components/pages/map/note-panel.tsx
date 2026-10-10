import { useLingui } from '@lingui/react/macro';
import { useSelector } from '@tanstack/react-form';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { formatDistanceToNowStrict } from 'date-fns';
import { Eye, Send } from 'lucide-react';
import { useState } from 'react';

import { MultiSelect } from '@/components/multi-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import type { NoteVisibility } from '@/db/schemas/enums/validation';
import { isValidLocale } from '@/db/schemas/locale/validation';
import type { Note } from '@/db/schemas/note/validation';
import { useDebounce } from '@/hooks/use-debounce';
import type {
  NoteComposerInput,
  NoteEditPatch,
} from '@/hooks/use-map-editor-actions';
import { cn } from '@/utils';
import type { ParsedCell } from '@/utils/editor-types';
import { useAppForm } from '@/utils/form';
import { dateFnsLocales } from '@/utils/lingui/i18n';
import { defaultLocale } from '@/utils/lingui/locales';

import { EmptyPanelText } from './empty-panel-text';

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
  members: { id: string; name: string }[] | undefined;
  notes: Note[];
  onDeleteNote: (noteId: string) => void;
  onFocusNote: (note: Note) => void;
  onStartEditNote: (note: Note) => void;
  userId?: string;
}) {
  const { i18n, t } = useLingui();

  const visibilityLabels: Record<NoteVisibility, string> = {
    custom: t`Private`,
    gm_only: t`GM only`,
    players: t`Public`,
  };

  const calendarLocale =
    dateFnsLocales[isValidLocale(i18n.locale) ? i18n.locale : defaultLocale];

  const memberNames = new Map(
    (members ?? []).map((member) => [member.id, member.name])
  );

  if (notes.length === 0) {
    return <EmptyPanelText>{t`No notes yet.`}</EmptyPanelText>;
  }

  return (
    <ul className='space-y-2'>
      {notes.map((note) => {
        const canEdit =
          canCreateNote && (note.ownerId === userId || canManageNotes);
        const authorName =
          note.ownerId === userId
            ? t`You`
            : (memberNames.get(note.ownerId) ?? t`Unknown user`);
        const created = formatDistanceToNowStrict(note.createdAt, {
          addSuffix: true,
          locale: calendarLocale,
        });

        return (
          <li
            className='group rounded-lg border border-zinc-800/70 bg-zinc-900/30 p-3 transition-colors hover:border-zinc-700'
            key={note.id}>
            <button
              className='block w-full min-w-0 text-left'
              onClick={() => onFocusNote(note)}
              type='button'>
              <p className='max-w-[20ch] truncate text-sm text-zinc-200'>
                {note.content.text}
              </p>
              <div className='mt-2 flex items-center gap-1.5 text-[11px] text-zinc-500'>
                <span className='truncate'>{authorName}</span>
                <span aria-hidden>·</span>
                <span className='shrink-0 font-mono'>
                  ({note.posX}, {note.posY})
                </span>
                <span aria-hidden>·</span>
                <span className='shrink-0'>{created}</span>
              </div>
            </button>
            <div className='mt-2.5 flex items-center justify-between gap-2'>
              <Badge
                variant='secondary'
                className='bg-zinc-700/60 px-1.5 text-[10px] text-zinc-300'>
                {visibilityLabels[note.visibility]}
              </Badge>
              {canEdit && (
                <div className='flex gap-1'>
                  <Button
                    className='h-6 px-2 text-[11px] text-zinc-400 hover:text-zinc-200'
                    onClick={() => onStartEditNote(note)}
                    size='sm'
                    variant='ghost'>
                    {t`Edit`}
                  </Button>
                  <Button
                    className='h-6 px-2 text-[11px] text-rose-400 hover:text-rose-300'
                    onClick={() => onDeleteNote(note.id)}
                    size='sm'
                    variant='ghost'>
                    {t`Delete`}
                  </Button>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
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
      const text = value.text.trim();
      if (!text || (!editingNoteId && !selectedCell)) return;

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

  const { data: users } = useQuery({
    ...trpc.user.search.queryOptions(
      debouncedSearch ? { search: debouncedSearch } : {}
    ),
    enabled: showUserPicker,
    placeholderData: keepPreviousData,
  });

  const visibilityOptions = [
    { label: t`Public`, ownerGmOnly: false, value: 'players' as const },
    { label: t`Private`, ownerGmOnly: false, value: 'custom' as const },
    { label: t`GM only`, ownerGmOnly: true, value: 'gm_only' as const },
  ];
  const visibleVisibilityOptions = visibilityOptions.filter(
    (option) => !option.ownerGmOnly || canManageNotes
  );

  const userOptions = (users ?? []).map((user) => ({
    label: user.name,
    value: user.id,
  }));

  const canSetVisibility = editingNoteId !== null || selectedCell !== null;
  const canSend =
    noteText.trim() !== '' && (editingNoteId !== null || selectedCell !== null);

  const visibilitySummary =
    noteVisibility === 'custom'
      ? noteUserIds.length > 0
        ? `${t`Private`} · ${noteUserIds.length}`
        : t`Private`
      : (visibilityOptions.find((option) => option.value === noteVisibility)
          ?.label ?? t`Public`);

  return (
    <form.Form form={form} className='space-y-2 border-t border-zinc-800 p-3'>
      {editingNoteId && (
        <div className='flex items-center justify-between text-[11px] text-zinc-500'>
          <span>{t`Editing note`}</span>
          <Button
            className='h-5 px-1.5 text-[11px] text-zinc-400 hover:text-zinc-200'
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
          {({ TextareaField }) => (
            <TextareaField
              className='resize-none border-zinc-700 bg-zinc-800/80 text-sm text-zinc-300'
              disabled={!canSetVisibility}
              maxLength={1000}
              placeholder={
                editingNoteId
                  ? t`Edit the note text...`
                  : selectedCell
                    ? t`Write a note for this cell...`
                    : t`Select a cell first...`
              }
              onKeyDown={(event) => {
                if (
                  event.key === 'Enter' &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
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
              className='h-9 flex-1 justify-start gap-2 border-zinc-700 bg-transparent text-xs text-zinc-300 hover:bg-zinc-800'
              disabled={!canSetVisibility}
              type='button'
              variant='outline'>
              <Eye className='size-3.5 shrink-0 text-zinc-400' />
              <span className='truncate'>{visibilitySummary}</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align='end'
            side='right'
            className='w-60 space-y-3 border-zinc-800 bg-[#111418] p-3 text-zinc-200'>
            <div className='flex rounded-md border border-zinc-700 p-0.5'>
              {visibleVisibilityOptions.map((option) => (
                <button
                  aria-pressed={noteVisibility === option.value}
                  className={cn(
                    'flex-1 rounded px-2 py-1 text-xs transition-colors',
                    noteVisibility === option.value
                      ? 'bg-zinc-700 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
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
                    className='border-zinc-700 bg-zinc-900 text-zinc-200'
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
          className='size-9 shrink-0 bg-emerald-600 text-emerald-950 hover:bg-emerald-500'
          disabled={!canSend}
          size='icon'>
          <Send className='size-4' />
        </form.SubmitButton>
      </div>
    </form.Form>
  );
}
