import { useEffect, useState } from 'react';

import { useDebounce } from './use-debounce';

export function useDebouncedUrlSearch(
  value: string,
  updateUrl: (value: string) => unknown
) {
  const [search, setSearch] = useState(value);
  const [previousValue, setPreviousValue] = useState(value);
  const debouncedSearch = useDebounce(search, 300);

  if (value !== previousValue) {
    setPreviousValue(value);
    setSearch(value);
  }

  useEffect(() => {
    updateUrl(debouncedSearch);
  }, [updateUrl, debouncedSearch]);

  return [search, setSearch] as const;
}
