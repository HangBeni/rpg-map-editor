import { useLingui } from '@lingui/react/macro';
import type { ColumnDef } from '@tanstack/react-table';

import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';

export function useTokenColumns(): ColumnDef<TokenTemplateWithAsset>[] {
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
      accessorKey: 'description',
      header: t`Description`,
    },
    {
      accessorKey: 'createdAt',
      header: t`Created`,
    },
    {
      accessorKey: 'updatedAt',
      header: t`Updated`,
    },
  ];
}
