import { queryOptions } from '@tanstack/react-query';
import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';

import { auth, type Session, type User } from '@/auth';

export type AuthType = {
  session: Session;
  user: User;
};

export const getUser = createServerFn({ method: 'GET' }).handler(async () => {
  const { headers } = getRequest();
  const session = await auth.api.getSession({
    headers,
    query: {
      disableCookieCache: true,
    },
  });
  return session as AuthType | null;
});

export const getUserQueryOptions = () =>
  queryOptions({
    queryKey: ['user'],
    queryFn: async () => {
      const user = await getUser();
      return user ?? null;
    },
    staleTime: 1000 * 60 * 5,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
