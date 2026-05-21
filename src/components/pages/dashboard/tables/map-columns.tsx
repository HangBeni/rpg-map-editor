import { useLingui } from '@lingui/react/macro';
import type { ColumnDef } from '@tanstack/react-table';

import type { MapMeta } from '@/db/schemas/map/validation';

export function useMapColumns(): ColumnDef<MapMeta>[] {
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
