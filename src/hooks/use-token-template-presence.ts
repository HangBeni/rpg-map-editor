import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useSubscription } from '@trpc/tanstack-react-query';
import { useEffect } from 'react';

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
  const active = !!userId && !!templateId;
  const presenceKey = ['token-presence', userId, templateId];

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
        onData: (event) => {
          if (!active || !userId || !templateId) return;
          if (event.templatePresence)
            queryClient.setQueryData(presenceKey, event.templatePresence);
          if (event.channel === RefetchChannel.tokenTemplateList) {
            queryClient.invalidateQueries({
              queryKey: trpc.tokenTemplate.list.pathKey(),
            });
            queryClient.invalidateQueries({
              queryKey: trpc.tokenTemplate.getById.queryKey({
                id: templateId,
              }),
            });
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
  };
}
