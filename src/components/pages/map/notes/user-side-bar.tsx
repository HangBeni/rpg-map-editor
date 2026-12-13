import { useLingui } from '@lingui/react/macro';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import {
  Lock,
  MessageSquareText,
  Pencil,
  ScrollText,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
import { Accordion } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { MapRole } from '@/db/schemas/enums/validation';
import type { GmHelperNote } from '@/db/schemas/gm-helper-note/validation';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { Note } from '@/db/schemas/note/validation';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import type {
  NoteComposerInput,
  NoteEditPatch,
} from '@/hooks/use-map-editor-actions';
import { cn } from '@/utils';
import type { ParsedCell } from '@/utils/editor-types';
import { getUserDisplayLabel } from '@/utils/name';
import { getPlacedTokenName } from '@/utils/token-instance';

import {
  EditorSidePanel,
  SidebarPanel,
  useEditorSidePanelClose,
} from '../editor/editor-sidebar';
import { EmptyPanelText } from '../shared/empty-panel-text';
import { NoteComposer, NoteList } from './note-panel';

type SharedMember = {
  id: string;
  name: string;
  role: MapRole;
  username?: string | null;
  showName?: boolean;
};

type PendingAccessAction =
  | { type: 'role'; member: SharedMember; nextRole: MapRole }
  | { type: 'revoke'; member: SharedMember };

function SharedWithList({
  canManage,
  map,
  members,
  sessionId,
}: {
  canManage: boolean;
  map?: MapWithChunks;
  members?: SharedMember[];
  sessionId?: string;
}) {
  const { t } = useLingui();
  const { trpc, queryClient } = useRouteContext({ from: '/_protected' });
  const { mutateAsync: revoke, isPending: revoking } = useMutation(
    trpc.map.revokeShare.mutationOptions()
  );
  const { mutateAsync: share, isPending: sharing } = useMutation(
    trpc.map.share.mutationOptions()
  );
  const { mutateAsync: setRole, isPending: settingRole } = useMutation(
    trpc.gameSession.setRole.mutationOptions()
  );

  const roleLabels: Record<MapRole, string> = {
    gm: t`GM`,
    owner: t`Owner`,
    player: t`Player`,
    viewer: t`Viewer`,
  };

  const [pendingAction, setPendingAction] =
    useState<PendingAccessAction | null>(null);

  if (!members || members.length <= 1) {
    return <EmptyPanelText>{t`No shared users yet.`}</EmptyPanelText>;
  }

  const busy = revoking || sharing || settingRole;

  const nextRoleFor = (member: SharedMember): MapRole =>
    map?.kind === 'play'
      ? member.role === 'player'
        ? 'viewer'
        : 'player'
      : member.role === 'viewer'
        ? 'player'
        : member.role === 'player'
          ? 'gm'
          : 'viewer';

  const executeAction = async (action: PendingAccessAction) => {
    try {
      switch (action.type) {
        case 'role':
          if (map?.kind === 'play' && sessionId) {
            await setRole({
              sessionId,
              userId: action.member.id,
              role: action.member.role === 'player' ? 'viewer' : 'player',
            });
            await queryClient.invalidateQueries(
              trpc.gameSession.get.queryOptions({ sessionId })
            );
          } else if (map?.kind === 'saved') {
            await share({
              mapId: map.id,
              role:
                action.member.role === 'viewer'
                  ? 'player'
                  : action.member.role === 'player'
                    ? 'gm'
                    : 'viewer',
              userIds: [action.member.id],
            });
          }
          break;
        case 'revoke':
          await revoke({ mapId: map?.id ?? '', userId: action.member.id });
          break;
      }
      await queryClient.invalidateQueries(
        trpc.map.sharedWith.queryOptions(map?.id ?? '')
      );
      setPendingAction(null);
    } catch (error) {
      toast.error(
        action.type === 'role'
          ? t`Could not change role`
          : t`Could not revoke user`,
        {
          description: Error.isError(error) ? error.message : undefined,
        }
      );
    }
  };

  const pendingMember = pendingAction?.member;
  const pendingLabel = pendingMember ? getUserDisplayLabel(pendingMember) : '';
  const pendingFrom = pendingMember ? roleLabels[pendingMember.role] : '';
  const pendingTo =
    pendingAction?.type === 'role' ? roleLabels[pendingAction.nextRole] : '';

  return (
    <>
      <ul className='space-y-1'>
        {members.map((member) => {
          const manageable = canManage && member.role !== 'owner';
          const canRevoke = manageable && map?.kind === 'saved';
          return (
            <li
              className='flex items-center justify-between gap-2'
              key={member.id}>
              <span className='min-w-0 text-sm wrap-break-word text-foreground'>
                {getUserDisplayLabel(member)}
              </span>
              <div className='flex shrink-0 items-center gap-1'>
                {manageable ? (
                  <Button
                    type='button'
                    size='sm'
                    variant='outline'
                    aria-label={t`Change role for ${getUserDisplayLabel(member)}`}
                    className='h-6 px-1.5 text-[10px]'
                    disabled={busy}
                    onClick={() =>
                      setPendingAction({
                        type: 'role',
                        member,
                        nextRole: nextRoleFor(member),
                      })
                    }>
                    {roleLabels[member.role]}
                  </Button>
                ) : (
                  <Badge
                    variant='secondary'
                    className='bg-accent px-1.5 text-[10px] text-foreground'>
                    {roleLabels[member.role]}
                  </Badge>
                )}
                {canRevoke && (
                  <Button
                    type='button'
                    size='sm'
                    variant='ghost'
                    aria-label={t`Revoke ${getUserDisplayLabel(member)}`}
                    disabled={busy}
                    onClick={() =>
                      setPendingAction({ type: 'revoke', member })
                    }>
                    <X />
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <BlockerDialog
        open={!!pendingAction}
        pending={busy}
        destructive={pendingAction?.type === 'revoke'}
        title={
          pendingAction?.type === 'role'
            ? t`Change ${pendingLabel}'s role?`
            : t`Revoke ${pendingLabel}?`
        }
        description={
          pendingAction?.type === 'role'
            ? t`${pendingLabel} will change from ${pendingFrom} to ${pendingTo}.`
            : t`${pendingLabel} will no longer have access to this map.`
        }
        confirmLabel={
          pendingAction?.type === 'role' ? t`Change role` : t`Revoke access`
        }
        onCancel={() => setPendingAction(null)}
        onProceed={
          pendingAction ? () => executeAction(pendingAction) : undefined
        }
      />
    </>
  );
}

function TokenList({
  canEditPlacedToken,
  onFocusToken,
  selectedTokenIds,
  tokens,
  userId,
}: {
  canEditPlacedToken: (token: PlacedToken) => boolean;
  onFocusToken: (token: PlacedToken, append?: boolean) => void;
  selectedTokenIds: ReadonlySet<string>;
  tokens: PlacedToken[];
  userId?: string;
}) {
  const { t } = useLingui();
  const closePanel = useEditorSidePanelClose();

  if (!tokens.length) {
    return <EmptyPanelText>{t`No tokens on the map yet.`}</EmptyPanelText>;
  }

  return (
    <ul className='space-y-1'>
      {tokens.map((token) => {
        const editable = canEditPlacedToken(token);
        const name = getPlacedTokenName(token);
        const yours = !!userId && token.ownerId === userId;
        return (
          <li key={token.id}>
            <button
              className={cn(
                'flex w-full min-w-0 items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left hover:bg-accent/60 focus-visible:outline-ring',
                selectedTokenIds.has(token.id) &&
                  'bg-accent ring-1 ring-primary'
              )}
              aria-pressed={selectedTokenIds.has(token.id)}
              aria-label={t`Focus ${name} on map`}
              onClick={(event) => {
                const append = event.metaKey || event.ctrlKey;
                onFocusToken(token, append);
                if (!append) closePanel?.();
              }}
              type='button'>
              <span className='min-w-0 truncate text-sm text-foreground'>
                {name}
              </span>
              <span className='flex shrink-0 items-center gap-1'>
                <span className='text-[10px] text-muted-foreground'>
                  ({token.posX}, {token.posY})
                </span>
                {yours && (
                  <Badge
                    variant='secondary'
                    className='bg-accent px-1.5 text-[10px] text-foreground'>
                    {t`Yours`}
                  </Badge>
                )}
                {editable ? (
                  <Pencil
                    className='size-3 text-muted-foreground'
                    aria-label={t`Can edit`}
                    role='img'
                  />
                ) : (
                  <Lock
                    className='size-3 text-muted-foreground'
                    aria-label={t`Read only`}
                    role='img'
                  />
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function EditorSidebarContent({
  canCreateNote,
  canManageNotes,
  className,
  gmHelperNotes,
  map,
  notes,
  onCreateNote,
  onDeleteNote,
  onFocusGmHelper,
  onFocusNote,
  onFocusToken,
  selectedTokenIds,
  onUpdateNote,
  scrollAreaClassName,
  selectedCell,
  sessionId,
  tokens,
  canEditPlacedToken,
  userId,
}: {
  canCreateNote: boolean;
  canManageNotes: boolean;
  className?: string;
  gmHelperNotes: GmHelperNote[];
  map?: MapWithChunks;
  notes: Note[];
  onCreateNote: (input: NoteComposerInput) => void;
  onDeleteNote: (noteId: string) => void;
  onFocusGmHelper: (note: GmHelperNote) => void;
  onFocusNote: (note: Note) => void;
  onFocusToken: (token: PlacedToken, append?: boolean) => void;
  selectedTokenIds: ReadonlySet<string>;
  onUpdateNote: (noteId: string, patch: NoteEditPatch) => void;
  scrollAreaClassName?: string;
  selectedCell: ParsedCell | null;
  sessionId?: string;
  tokens: PlacedToken[];
  canEditPlacedToken: (token: PlacedToken) => boolean;
  userId?: string;
}) {
  const { t } = useLingui();
  const closePanel = useEditorSidePanelClose();
  const { trpc } = useRouteContext({
    from: '/_protected',
  });
  const { data: members } = useQuery(
    trpc.map.sharedWith.queryOptions(map?.id ?? '', {
      enabled: !!map,
    })
  );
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
        <div className={cn('space-y-2 p-2', sessionId && 'mt-7 sm:mt-0')}>
          <Accordion
            className='space-y-2'
            defaultValue={['shared-with', 'notes', 'gm-notes', 'tokens']}
            type='multiple'>
            <SidebarPanel
              count={sharedCount}
              icon={<Users className='size-4' />}
              title={t`Shared with`}
              value='shared-with'>
              <SharedWithList
                canManage={canManageNotes}
                map={map}
                members={members}
                sessionId={sessionId}
              />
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

            {canManageNotes && (
              <SidebarPanel
                count={gmHelperNotes.length}
                icon={<ScrollText className='size-4' />}
                title={t`GM notes`}
                value='gm-notes'>
                {gmHelperNotes.length ? (
                  <ul className='space-y-1'>
                    {gmHelperNotes.map((note) => {
                      const name = note.name;
                      return (
                        <li key={note.id}>
                          <button
                            className='flex w-full min-w-0 items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left hover:bg-accent/60 focus-visible:outline-ring'
                            aria-label={t`Focus ${name} on map`}
                            title={name}
                            onClick={() => {
                              onFocusGmHelper(note);
                              closePanel?.();
                            }}
                            type='button'>
                            <span className='min-w-0 truncate text-sm text-foreground'>
                              {name}
                            </span>
                            <span className='shrink-0 text-[10px] text-muted-foreground'>
                              ({note.posX}, {note.posY})
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <EmptyPanelText>{t`No notes yet.`}</EmptyPanelText>
                )}
              </SidebarPanel>
            )}

            <SidebarPanel
              count={tokens.length}
              icon={<Swords className='size-4' />}
              title={t`Tokens`}
              value='tokens'>
              <TokenList
                canEditPlacedToken={canEditPlacedToken}
                onFocusToken={onFocusToken}
                selectedTokenIds={selectedTokenIds}
                tokens={tokens}
                userId={userId}
              />
            </SidebarPanel>
          </Accordion>
        </div>
      </ScrollArea>
      {canCreateNote && (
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
      )}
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
      docked={!props.sessionId}
      side='left'
      storageKey='map_editor_left_user_panel_open'
      title={t`Details`}
      widthClassName='w-92'>
      <EditorSidebarContent
        className='h-full'
        scrollAreaClassName='h-full'
        {...props}
      />
    </EditorSidePanel>
  );
}
