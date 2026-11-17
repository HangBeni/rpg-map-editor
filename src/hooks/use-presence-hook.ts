import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';

import { mapPresenceKey } from '@/collections/query-keys';

export function useCachedPresence<Peer>(queryKey: readonly unknown[]) {
  const { data = [] } = useQuery<Peer[]>({
    queryKey,
    queryFn: () => [],
    enabled: false,
    placeholderData: undefined,
  });
  return data;
}

export function usePresence({ mapId }: { mapId?: string }) {
  const { auth } = useRouteContext({
    from: '/_protected',
  });
  const userId = auth?.user.id;
  const presence = useCachedPresence<string>(mapPresenceKey(userId, mapId));

  return { presence, presenceLength: presence.length };
}
