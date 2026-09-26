import { useLingui } from '@lingui/react/macro';
import type { ColumnDef } from '@tanstack/react-table';

import type { MapListItem } from '@/db/schemas/map/validation';

export function useMapColumns(): ColumnDef<MapListItem>[] {
  const { t } = useLingui();
  return [
    {
      accessorKey: 'id',
      header: t`ID`,
    },
    {
      accessorKey: 'name',
      header: t`Name`,
    },
    {
      accessorKey: 'width',
      header: t`Width`,
    },
    {
      accessorKey: 'height',
      header: t`Height`,
    },
    {
      accessorKey: 'chunkSize',
      header: t`Chunk size`,
    },
    {
      accessorKey: 'public',
      header: t`Visibility`,
    },
    {
      accessorKey: 'updatedAt',
      header: t`Updated`,
    },
  ];
}
