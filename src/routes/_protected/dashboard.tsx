import { useLingui } from '@lingui/react/macro';
import {
  createFileRoute,
  redirect,
  stripSearchParams,
  useSearch,
} from '@tanstack/react-router';
import { Map as MapIcon, Swords } from 'lucide-react';

import { MultiSelect } from '@/components/multi-select';
import ActionGroup from '@/components/pages/dashboard/action-group';
import ItemBrowser from '@/components/pages/dashboard/item-browser';
import { useDashboardBrowserSearch } from '@/hooks/use-dashboard-browser-search';
import { getUserQueryOptions } from '@/utils/auth-utils';
import {
  type DashboardItemType,
  dashboardItemTypes,
  mapBrowsingSearchDefaults,
  mapBrowsingSearchSchema,
  tokenBrowsingSearchDefaults,
  tokenBrowsingSearchSchema,
} from '@/utils/schemas/browsing';
import {
  mapListInfiniteQueryConfig,
  tokenTemplateListInfiniteQueryConfig,
} from '@/utils/trpc';

export const Route = createFileRoute('/_protected/dashboard')({
  validateSearch: mapBrowsingSearchSchema.and(tokenBrowsingSearchSchema),
  search: {
    middlewares: [
      stripSearchParams({
        ...mapBrowsingSearchDefaults,
        ...tokenBrowsingSearchDefaults,
      }),
    ],
  },
  beforeLoad: async ({ context: { queryClient, trpc } }) => {
    const auth = await queryClient.ensureQueryData(getUserQueryOptions());
    if (!auth?.user) {
      throw redirect({ to: '/login' });
    }
    await Promise.all([
      queryClient.ensureInfiniteQueryData(
        trpc.map.list.infiniteQueryOptions(
          mapBrowsingSearchDefaults,
          mapListInfiniteQueryConfig
        )
      ),
      queryClient.ensureInfiniteQueryData(
        trpc.tokenTemplate.list.infiniteQueryOptions(
          tokenBrowsingSearchDefaults,
          tokenTemplateListInfiniteQueryConfig
        )
      ),
    ]);
    return { auth };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useLingui();
  const { setTypes } = useDashboardBrowserSearch();
  const { types } = useSearch({ from: '/_protected/dashboard' });
  const typeOptions = [
    {
      label: t`Maps`,
      value: 'maps',
      icon: MapIcon,
    },
    {
      label: t`Tokens`,
      value: 'tokens',
      icon: Swords,
    },
  ];

  return (
    <div className='p-3'>
      <div className='flex w-full flex-col gap-6'>
        <div className='flex flex-col justify-between gap-3 border-b pb-4 sm:flex-row sm:items-center lg:justify-between'>
          <MultiSelect
            className='w-full sm:w-64'
            onValueChange={(value) =>
              setTypes(
                value.filter((item): item is DashboardItemType =>
                  dashboardItemTypes.includes(item as DashboardItemType)
                )
              )
            }
            options={typeOptions}
            placeholder={t`Type`}
            value={types}
          />
          <ActionGroup />
        </div>

        <div className='grid gap-4'>
          <ItemBrowser />
          {/*Aside latest activity island*/}
          <aside />
        </div>
      </div>
    </div>
  );
}
