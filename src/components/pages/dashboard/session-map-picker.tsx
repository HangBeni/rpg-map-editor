import { useLingui } from '@lingui/react/macro';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { Check, Loader2 } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Label } from '@/components/ui/label';
import { useDebounce } from '@/hooks/use-debounce';
import { cn } from '@/utils';
import { mapListInfiniteQueryConfig } from '@/utils/trpc';

export function SessionMapPicker({
  value,
  onChange,
  disabled = false,
}: {
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  const { t } = useLingui();
  const { trpc } = useRouteContext({ from: '/_protected' });
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const {
    data,
    isPending,
    isError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch,
  } = useInfiniteQuery(
    trpc.map.list.infiniteQueryOptions(
      { search: debouncedSearch, sorting: [], limit: 20, manageableOnly: true },
      mapListInfiniteQueryConfig
    )
  );

  const maps = data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <div className='grid gap-2'>
      <Label>{t`Source map`}</Label>
      <Command shouldFilter={false}>
        <CommandInput
          className='h-9'
          disabled={disabled}
          onValueChange={(next) => {
            setSearch(next);
            onChange('');
          }}
          placeholder={t`Search saved maps`}
          value={search}
        />
        <CommandList>
          {isPending ? (
            <div className='flex items-center justify-center py-6'>
              <Loader2 className='animate-spin' />
            </div>
          ) : isError ? (
            <div className='p-2'>
              <Button
                type='button'
                variant='outline'
                onClick={async () => {
                  await refetch();
                }}>
                {t`Retry loading maps`}
              </Button>
            </div>
          ) : (
            <>
              <CommandEmpty>{t`No saved maps you own or manage.`}</CommandEmpty>
              <CommandGroup>
                {maps.map((map) => (
                  <CommandItem
                    disabled={disabled}
                    key={map.id}
                    onSelect={() => onChange(map.id)}
                    value={map.id}>
                    {map.name}
                    <Check
                      className={cn(
                        'ml-auto',
                        value === map.id ? 'opacity-100' : 'opacity-0'
                      )}
                    />
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}
        </CommandList>
      </Command>
      {hasNextPage ? (
        <Button
          type='button'
          variant='outline'
          disabled={isFetchingNextPage || disabled}
          onClick={async () => {
            await fetchNextPage();
          }}>
          {t`Load more`}
        </Button>
      ) : null}
      <p className='text-xs text-muted-foreground'>
        {t`Creates a private copy. The saved map stays unchanged.`}
      </p>
    </div>
  );
}
