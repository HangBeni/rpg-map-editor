import { useLingui } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useId, useLayoutEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  getSrdCreatureType,
  type TokenCatalogCategory,
} from '@/utils/token-import/srd';

const RESULT_LIMIT = 12;
const CATALOG_STALE_TIME = 60 * 60 * 1000;

type CatalogKind = 'monster' | 'npc' | 'item';
type CatalogEntry = {
  category: TokenCatalogCategory;
  id: string;
  name: string;
};

type Selection = { entry: CatalogEntry; status: 'loading' | 'error' };

function normalizeSearch(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '-');
}

function matchRank(entry: CatalogEntry, query: string) {
  const name = normalizeSearch(entry.name);
  const id = normalizeSearch(entry.id);
  if (name === query || id === query) return 0;
  if (name.startsWith(query) || id.startsWith(query)) return 1;
  if (name.includes(query) || id.includes(query)) return 2;
  return Infinity;
}

export function TokenCatalogSearch({
  itemOnly,
  disabled,
  onSelect,
}: {
  itemOnly?: boolean;
  disabled?: boolean;
  onSelect: (
    json: string,
    catalogId: string,
    portraitUrl: string | null
  ) => void;
}) {
  const { t } = useLingui();
  const { trpc, queryClient } = useRouteContext({ from: '/_protected' });
  const searchId = useId();
  const request = useRef(0);
  const [category, setCategory] = useState<CatalogKind>('monster');
  const [search, setSearch] = useState('');
  const [selection, setSelection] = useState<Selection>();
  const kind = itemOnly ? 'item' : category;

  useLayoutEffect(() => {
    return () => {
      request.current += 1;
    };
  }, []);

  const index = useQuery(
    trpc.tokenTemplate.catalogIndex.queryOptions(
      { kind: kind === 'npc' ? 'monster' : kind },
      { staleTime: CATALOG_STALE_TIME, placeholderData: undefined }
    )
  );

  const query = normalizeSearch(search);
  const matches = (index.data ?? [])
    .filter((entry) => kind === 'item' || getSrdCreatureType(entry.id) === kind)
    .map((entry) => ({ entry, rank: matchRank(entry, query) }))
    .filter(({ rank }) => rank !== Infinity)
    .sort(
      (a, b) => a.rank - b.rank || a.entry.name.localeCompare(b.entry.name)
    );

  const resetSelection = () => {
    request.current += 1;
    setSelection(undefined);
  };

  const selectEntry = async (entry: CatalogEntry) => {
    const currentRequest = ++request.current;
    setSelection({ entry, status: 'loading' });

    let json: string;
    let portraitUrl: string | null;
    try {
      ({ json, portraitUrl } = await queryClient.fetchQuery(
        trpc.tokenTemplate.catalogEntry.queryOptions(
          { category: entry.category, id: entry.id },
          { staleTime: CATALOG_STALE_TIME }
        )
      ));
    } catch {
      if (currentRequest === request.current) {
        setSelection({ entry, status: 'error' });
      }
      return;
    }

    if (currentRequest !== request.current) return;
    setSelection(undefined);
    onSelect(json, entry.id, portraitUrl);
  };

  const categoryLabels = {
    monsters: t`Monsters`,
    equipment: t`Equipment`,
    'magic-items': t`Magic items`,
  };
  const kindLabels = {
    monster: categoryLabels.monsters,
    npc: t`NPCs`,
    item: t`Items`,
  };
  const searchLabels = {
    monster: t`Search monsters`,
    npc: t`Search NPCs`,
    item: t`Search items`,
  };
  const visibleMatches =
    kind === 'npc' ? matches : matches.slice(0, RESULT_LIMIT);

  return (
    <div className='grid gap-3'>
      {!itemOnly && (
        <div
          className='flex flex-wrap gap-2'
          role='group'
          aria-label={t`Catalog category`}>
          {(['monster', 'npc', 'item'] as const).map((option) => (
            <Button
              key={option}
              type='button'
              size='sm'
              variant={kind === option ? 'secondary' : 'outline'}
              aria-pressed={kind === option}
              disabled={disabled}
              onClick={() => {
                if (kind === option) return;
                resetSelection();
                setCategory(option);
              }}>
              {kindLabels[option]}
            </Button>
          ))}
        </div>
      )}
      <div className='grid gap-2'>
        <Label htmlFor={searchId}>{searchLabels[kind]}</Label>
        <Input
          id={searchId}
          type='search'
          placeholder={t`Name or ID`}
          value={search}
          disabled={disabled}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault();
            }
          }}
          onChange={(event) => {
            resetSelection();
            setSearch(event.currentTarget.value);
          }}
        />
      </div>
      <div
        role='status'
        className='text-sm text-muted-foreground empty:sr-only'>
        {index.isLoading && t`Loading catalog…`}
        {index.isSuccess && matches.length === 0 && t`No matching entries.`}
        {index.isSuccess &&
          matches.length > visibleMatches.length &&
          t`Showing the first ${RESULT_LIMIT} matches. Refine your search to see more.`}
      </div>
      {index.isError && (
        <div className='flex flex-wrap items-center gap-2 text-sm'>
          <p role='alert' className='text-destructive'>
            {t`Could not load the catalog.`}
          </p>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={disabled}
            loading={index.isFetching}
            onClick={() => void index.refetch()}>
            {t`Retry`}
          </Button>
        </div>
      )}
      {matches.length > 0 && (
        <ul className='max-h-52 divide-y overflow-y-auto rounded-md border sm:max-h-72'>
          {visibleMatches.map(({ entry }) => {
            const loading =
              selection?.status === 'loading' &&
              selection.entry.id === entry.id &&
              selection.entry.category === entry.category;

            return (
              <li key={`${entry.category}/${entry.id}`}>
                <Button
                  type='button'
                  size='sm'
                  variant='ghost'
                  className='w-full justify-start rounded-none bg-transparent [&>div]:min-w-0 [&>div]:flex-1 [&>div]:justify-between'
                  disabled={disabled}
                  loading={loading}
                  onClick={() => void selectEntry(entry)}>
                  <span className='truncate' title={entry.name}>
                    {entry.name}
                  </span>
                  {kind === 'item' && (
                    <span className='shrink-0 text-xs text-muted-foreground'>
                      {categoryLabels[entry.category]}
                    </span>
                  )}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {selection?.status === 'loading' && (
        <p role='status' className='text-sm text-muted-foreground'>
          {t`Loading ${selection.entry.name}…`}
        </p>
      )}
      {selection?.status === 'error' && (
        <div className='flex flex-wrap items-center gap-2 text-sm'>
          <p role='alert' className='text-destructive'>
            {t`Could not load ${selection.entry.name}.`}
          </p>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={disabled}
            onClick={() => void selectEntry(selection.entry)}>
            {t`Retry`}
          </Button>
        </div>
      )}
      <a
        href='https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1.pdf'
        target='_blank'
        rel='noreferrer'
        className='w-fit text-xs text-muted-foreground underline underline-offset-2'>
        {t`Source: D&D SRD 5.1`}
      </a>
    </div>
  );
}
