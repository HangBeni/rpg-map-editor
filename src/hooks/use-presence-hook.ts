import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';

import { mapPresenceKey } from '@/collections/query-keys';

export function usePresence({ mapId }: { mapId?: string }) {
  const { auth } = useRouteContext({
    from: '/_protected',
  });
  const userId = auth?.user.id;
  const { data: presence = [] } = useQuery<string[]>({
    queryKey: mapPresenceKey(userId, mapId),
    queryFn: () => [],
    enabled: false,
    placeholderData: undefined,
  });

  // The authorized map subscription owns presence and updates this query cache.

  return { presence, presenceLength: presence.length };
}
