import { Trans } from '@lingui/react';
import { useLingui } from '@lingui/react/macro';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useRouteContext, useSearch } from '@tanstack/react-router';
import { Swords } from 'lucide-react';
import { useMemo, useState } from 'react';

import { MultiSelect } from '@/components/multi-select';
import { SectionGrid } from '@/components/pages/dashboard/section-grid';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  getTokenTemplateMessage,
  tokenTemplateTypes,
} from '@/db/schemas/token-template/metadata/validation';
import { useDashboardBrowserSearch } from '@/hooks/use-dashboard-browser-search';
import { useDebouncedUrlSearch } from '@/hooks/use-debounced-url-search';
import {
  type ItemVisibility,
  type TokenTableSortColumn,
  type TokenTemplateTypeFilter,
} from '@/utils/schemas/browsing';
import { tokenTemplateListInfiniteQueryConfig } from '@/utils/trpc';

import { TokenCard } from './card';
import { TokenGridSkeleton } from './skeleton';

type TokenSorting = { id: TokenTableSortColumn; desc: boolean }[];

const sortToSorting: Record<string, TokenSorting> = {
  name: [{ id: 'name', desc: false }],
  oldest: [{ id: 'createdAt', desc: false }],
  recent: [{ id: 'updatedAt', desc: true }],
};

export default function TokenGrid() {
  const { t } = useLingui();
  const typeFilterOptions = [
    { value: 'all', label: t`All types` },
    ...tokenTemplateTypes.map((type) => ({
      value: type,
      label: <Trans {...getTokenTemplateMessage(type)} />,
    })),
  ] as const;
  const { trpc } = useRouteContext({ from: '/_protected/dashboard' });
  const { tokenSearch } = useSearch({ from: '/_protected/dashboard' });
  const { setTokenSearch } = useDashboardBrowserSearch();
  const [localSearch, setLocalSearch] = useDebouncedUrlSearch(
    tokenSearch,
    setTokenSearch
  );
  const [visibility, setVisibility] = useState<ItemVisibility>('all');
  const [sort, setSort] = useState('recent');
  const [type, setType] = useState<TokenTemplateTypeFilter>('all');
  const [tags, setTags] = useState<string[]>([]);
  const queryInput = useMemo(
    () => ({
      search: tokenSearch,
      sorting: sortToSorting[sort] ?? sortToSorting.recent,
      tags,
      type,
      visibility,
    }),
    [tokenSearch, sort, tags, type, visibility]
  );

  const query = useInfiniteQuery(
    trpc.tokenTemplate.list.infiniteQueryOptions(
      queryInput,
      tokenTemplateListInfiniteQueryConfig
    )
  );

  const tagsQuery = useQuery(trpc.tokenTemplate.listTags.queryOptions());
  const tagOptions = useMemo(
    () => (tagsQuery.data ?? []).map((tag) => ({ label: tag, value: tag })),
    [tagsQuery.data]
  );

  return (
    <SectionGrid
      emptyDescription={t`Create a token template or change filters`}
      emptyTitle={t`No tokens found`}
      endMessage={t`No more loadable tokens`}
      extraFilterCount={Number(type !== 'all') + Number(tags.length > 0)}
      extraFilters={
        <>
          <Select
            onValueChange={(value) => setType(value as TokenTemplateTypeFilter)}
            value={type}>
            <SelectTrigger
              aria-label={t`Type`}
              className='min-h-11 flex-auto sm:min-h-10 sm:flex-none'>
              <SelectValue placeholder={t`Type`} />
            </SelectTrigger>
            <SelectContent>
              {typeFilterOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <MultiSelect
            aria-label={t`Filter by tags`}
            className='min-h-11 w-28 min-w-0 flex-auto sm:min-h-10 sm:w-40 sm:flex-none [&>div]:w-full'
            maxCount={0}
            enableSearch
            onValueChange={setTags}
            options={tagOptions}
            placeholder={t`Tags`}
            value={tags}
          />
        </>
      }
      icon={Swords}
      onSearchChange={setLocalSearch}
      onSortChange={setSort}
      onVisibilityChange={setVisibility}
      query={query}
      renderCard={(token) => <TokenCard key={token.id} token={token} />}
      renderSkeleton={() => <TokenGridSkeleton />}
      searchAriaLabel={t`Search tokens`}
      searchPlaceholder={t`Search by name, ID, or description`}
      searchValue={localSearch}
      sortOptions={[
        { value: 'recent', label: t`Recent` },
        { value: 'name', label: t`Name` },
        { value: 'oldest', label: t`Oldest` },
      ]}
      sortValue={sort}
      title={t`Tokens`}
      visibility={visibility}
    />
  );
}
