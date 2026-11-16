import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useSubscription } from '@trpc/tanstack-react-query';
import { useEffect, useState } from 'react';

import { templateCollectionKey } from '@/collections/query-keys';
import type { TemplatePresencePeer } from '@/server/presence';
import { getAudioPeerId } from '@/utils/audio-peer';
import { RefetchChannel } from '@/utils/refetch-channels';

export function useTokenTemplatePresence({
  templateId,
  editing,
  activeField,
}: {
  templateId?: string;
  editing: boolean;
  activeField?: string;
}) {
  const { auth, trpc, queryClient } = useRouteContext({
    from: '/_protected/token/$id',
  });
  const userId = auth?.user.id;
  const clientId = getAudioPeerId();
  const active = !!userId;
  const presenceKey = ['token-presence', userId, templateId];
  const [refreshError, setRefreshError] = useState<{
    templateId?: string;
    error: unknown;
  }>();

  const { data: peers = [] } = useQuery<TemplatePresencePeer[]>({
    queryKey: presenceKey,
    queryFn: () => [],
    enabled: false,
    placeholderData: undefined,
  });

  const { mutate: reportEditing } = useMutation(
    trpc.sync.setTemplateEditing.mutationOptions()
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
          // Reconnection creates a new presence registration without editing state.
          if (event.channel === null && templateId)
            reportEditing({
              templateId,
              clientId,
              editing,
              fields: activeField ? [activeField] : [],
            });
          if (
            event.channel !== null &&
            event.channel !== RefetchChannel.tokenTemplateList
          )
            return;
          try {
            await Promise.all([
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
            ]);
            if (event.channel === null) setRefreshError(undefined);
          } catch (error) {
            setRefreshError({ templateId, error });
          }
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
      clientId,
      editing,
      fields: activeField ? [activeField] : [],
    });
  }, [
    active,
    userId,
    templateId,
    clientId,
    editing,
    activeField,
    reportEditing,
  ]);

  return {
    peers,
    connecting: active && subscription.status === 'connecting',
    error: active
      ? ((refreshError?.templateId === templateId
          ? refreshError?.error
          : null) ?? subscription.error)
      : null,
    retry: () => subscription.reset(),
  };
}
