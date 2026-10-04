import { t } from '@lingui/core/macro';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useRouteContext, useSearch } from '@tanstack/react-router';
import { Swords } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { MultiSelect } from '@/components/multi-select';
import { SectionGrid } from '@/components/pages/dashboard/section-grid';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useDashboardBrowserSearch } from '@/hooks/use-dashboard-browser-search';
import { useDebounce } from '@/hooks/use-debounce';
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

const typeFilterOptions = [
  { value: 'all', label: t`All types` },
  { value: 'character', label: t`Character` },
  { value: 'npc', label: t`NPC` },
  { value: 'monster', label: t`Monster` },
  { value: 'neutral', label: t`Neutral` },
] as const;

export default function TokenGrid() {
  const { trpc } = useRouteContext({ from: '/_protected/dashboard' });
  const { tokenSearch } = useSearch({ from: '/_protected/dashboard' });
  const { setTokenSearch } = useDashboardBrowserSearch();
  const [localSearch, setLocalSearch] = useState(tokenSearch);
  const [prevTokenSearch, setPrevTokenSearch] = useState(tokenSearch);
  const [visibility, setVisibility] = useState<ItemVisibility>('all');
  const [sort, setSort] = useState('recent');
  const [type, setType] = useState<TokenTemplateTypeFilter>('all');
  const [tags, setTags] = useState<string[]>([]);
  const debouncedSearchString = useDebounce(localSearch, 300);

  if (tokenSearch !== prevTokenSearch) {
    setPrevTokenSearch(tokenSearch);
    setLocalSearch(tokenSearch);
  }

  useEffect(() => {
    setTokenSearch(debouncedSearchString);
  }, [setTokenSearch, debouncedSearchString]);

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

  const count = query.data?.pages.at(-1)?.meta.totalRowCount ?? 0;

  return (
    <SectionGrid
      count={count}
      emptyDescription={t`Create a token template or change filters to see results here.`}
      emptyTitle={t`No tokens found`}
      endMessage={t`No more loadable tokens`}
      extraFilters={
        <>
          <Select
            onValueChange={(value) => setType(value as TokenTemplateTypeFilter)}
            value={type}>
            <SelectTrigger className='w-36'>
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
            className='w-48'
            enableSearch
            onValueChange={setTags}
            options={tagOptions}
            placeholder={t`Filter by tags`}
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
      subtitle={t`Characters, monsters, and props`}
      title={t`Tokens`}
      visibility={visibility}
    />
  );
}
