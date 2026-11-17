import { useMutation } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useSubscription } from '@trpc/tanstack-react-query';
import { useEffect, useState } from 'react';

import {
  templateCollectionKey,
  templatePresenceKey,
} from '@/collections/query-keys';
import { useCachedPresence } from '@/hooks/use-presence-hook';
import { useRefreshError } from '@/hooks/use-refresh-error';
import type { TemplatePresencePeer } from '@/server/presence';
import { getAudioPeerId } from '@/utils/audio-peer';
import { RefetchChannel } from '@/utils/refetch-channels';

export const templateEditingScope = { id: 'template-editing' };

export function useTokenTemplatePresence({
  templateId,
  expectedVersion,
  editing,
  activeField,
}: {
  templateId?: string;
  expectedVersion?: number;
  editing: boolean;
  activeField?: string;
}) {
  const { auth, trpc, queryClient } = useRouteContext({
    from: '/_protected/token/$id',
  });
  const userId = auth?.user.id;
  const clientId = getAudioPeerId();
  const active = !!userId;
  const presenceKey = templatePresenceKey(userId, templateId);
  const refresh = useRefreshError(JSON.stringify([userId, templateId]));
  const [editConflict, setEditConflict] = useState<{
    userId?: string;
    templateId: string;
    expectedVersion?: number;
  }>();
  const conflicted =
    !!templateId &&
    editConflict?.userId === userId &&
    editConflict?.templateId === templateId &&
    editConflict?.expectedVersion === expectedVersion;

  const peers = useCachedPresence<TemplatePresencePeer>(presenceKey);

  const {
    mutate: reportEditing,
    error: editingError,
    variables: editingInput,
  } = useMutation(
    trpc.sync.setTemplateEditing.mutationOptions({
      scope: templateEditingScope,
      onError: (error, input) => {
        if (input.editing && error.data?.code === 'CONFLICT')
          setEditConflict({
            userId,
            templateId: input.templateId,
            expectedVersion: input.expectedVersion,
          });
      },
    })
  );

  const subscription = useSubscription(
    trpc.sync.listen.subscriptionOptions(
      { templateId, clientId },
      {
        enabled: active,
        onData: async (event) => {
          if (!active || !userId) return;
          if (event.templatePresence)
            queryClient.setQueryData(presenceKey, event.templatePresence);
          // Reconnection or an out-of-order report can clear this tab's lock.
          if (
            templateId &&
            !conflicted &&
            (event.channel === null ||
              (editing &&
                event.templatePresence &&
                !event.templatePresence.some(
                  (peer) => peer.userId === userId && peer.editing
                )))
          )
            reportEditing({
              templateId,
              expectedVersion,
              clientId,
              editing,
              fields: activeField ? [activeField] : [],
            });
          if (
            event.channel !== null &&
            event.channel !== RefetchChannel.tokenTemplateList
          )
            return;
          await refresh.track(event.channel === null, () =>
            Promise.all([
              queryClient.invalidateQueries(
                { queryKey: trpc.tokenTemplate.list.pathKey() },
                { throwOnError: true }
              ),
              queryClient.invalidateQueries(
                { queryKey: templateCollectionKey(userId) },
                { throwOnError: true }
              ),
              ...(templateId
                ? [
                    queryClient.invalidateQueries(
                      {
                        queryKey: trpc.tokenTemplate.getById.queryKey({
                          id: templateId,
                        }),
                      },
                      { throwOnError: true }
                    ),
                    queryClient.invalidateQueries(
                      {
                        queryKey: trpc.tokenTemplate.sharedWith.queryKey({
                          id: templateId,
                        }),
                      },
                      { throwOnError: true }
                    ),
                  ]
                : []),
            ])
          );
        },
        onError: (error) => {
          if (
            error.data?.code !== 'FORBIDDEN' &&
            error.data?.code !== 'UNAUTHORIZED'
          )
            return;
          queryClient.removeQueries({
            queryKey: presenceKey,
          });
          if (templateId)
            void queryClient
              .resetQueries({
                queryKey: trpc.tokenTemplate.getById.queryKey({
                  id: templateId,
                }),
              })
              .catch(console.error);
          void queryClient.invalidateQueries({
            queryKey: trpc.tokenTemplate.list.pathKey(),
          });
        },
      }
    )
  );

  useEffect(() => {
    if (!active || !userId || !templateId) return;
    reportEditing({
      templateId,
      expectedVersion,
      clientId,
      editing: editing && !conflicted,
      fields: !conflicted && activeField ? [activeField] : [],
    });
  }, [
    active,
    userId,
    templateId,
    expectedVersion,
    clientId,
    editing,
    activeField,
    conflicted,
    reportEditing,
  ]);

  return {
    peers,
    conflicted,
    requireReload: () => {
      if (templateId) setEditConflict({ userId, templateId, expectedVersion });
    },
    acquiringLock:
      active &&
      !!templateId &&
      editing &&
      !conflicted &&
      !peers.some((peer) => peer.userId === userId && peer.editing),
    connecting: active && subscription.status === 'connecting',
    error: active
      ? (refresh.error ??
        subscription.error ??
        (editingInput?.templateId === templateId &&
        editingError?.data?.code !== 'CONFLICT'
          ? editingError
          : null))
      : null,
    retry: () => subscription.reset(),
  };
}
