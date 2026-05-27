import { keepPreviousData } from '@tanstack/react-query';
import type { inferRouterOutputs } from '@trpc/server';

import type { AppRouter } from '@/trpc/routers';

type MapListOutput = inferRouterOutputs<AppRouter>['map']['list'];
type TokenTemplateListOutput =
  inferRouterOutputs<AppRouter>['tokenTemplate']['list'];

export const mapListInfiniteQueryConfig = {
  initialCursor: 0,
  getNextPageParam: (lastPage: MapListOutput) => lastPage.nextCursor,
  refetchOnWindowFocus: false,
  placeholderData: keepPreviousData,
  revalidateIfStale: true,
};

export const tokenTemplateListInfiniteQueryConfig = {
  initialCursor: 0,
  getNextPageParam: (lastPage: TokenTemplateListOutput) => lastPage.nextCursor,
  refetchOnWindowFocus: false,
  placeholderData: keepPreviousData,
  revalidateIfStale: true,
};
