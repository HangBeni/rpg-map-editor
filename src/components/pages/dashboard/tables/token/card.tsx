import { Trans, useLingui } from '@lingui/react/macro';
import { Link } from '@tanstack/react-router';
import type { Row } from '@tanstack/react-table';
import { Clock, FileText, Image as ImageIcon, UserRound } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';
import { formatDate } from '@/utils';

export function TokenCard({ row }: { row: Row<TokenTemplateWithAsset> }) {
  const { t } = useLingui();
  const token = row.original;
  const hasImageIcon =
    token.iconAsset?.url &&
    token.iconAsset?.mimeType?.toLowerCase().startsWith('image/');

  return (
    <Link
      className='group relative overflow-hidden rounded-lg border border-border/50 bg-card/80 p-4 text-card-foreground transition duration-200 hover:border-primary/30 hover:bg-card hover:shadow-sm'
      params={{ id: token.id }}
      to='/token/$id'>
      <div className='absolute inset-x-0 top-0 h-px bg-linear-to-r from-violet-500 via-sky-500 to-emerald-400 opacity-70' />

      <div className='flex items-start gap-3'>
        <div className='flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border/50 bg-background/60'>
          {hasImageIcon ? (
            <img
              alt={token.name}
              className='size-full object-cover'
              src={token.iconAsset?.url ?? undefined}
            />
          ) : (
            <ImageIcon className='size-5 text-muted-foreground' />
          )}
        </div>
        <div className='min-w-0 flex-1 space-y-1'>
          <div className='flex items-start justify-between gap-3'>
            <p className='truncate font-semibold text-base'>{token.name}</p>
            <Badge className='shrink-0 gap-1 rounded-md' variant='outline'>
              <UserRound className='size-3' />
              {token.createdBy && t`Mine`}
            </Badge>
            <Badge className='shrink-0 gap-1 rounded-md' variant='outline'>
              {token.public ? t`Public` : t`Private`}
            </Badge>
          </div>
          <p className='truncate font-mono text-muted-foreground text-xs'>
            {token.id}
          </p>
        </div>
      </div>

      <div className='mt-5 rounded-lg border border-border/40 bg-background/50 p-3 transition-colors group-hover:bg-background/80'>
        <div className='flex items-center gap-2 text-muted-foreground text-xs'>
          <FileText className='size-4' />
          <span>
            <Trans>Description</Trans>
          </span>
        </div>
        <p className='mt-2 line-clamp-2 min-h-10 text-sm'>
          {token.description || t`No description`}
        </p>
      </div>

      <div className='mt-4 flex items-center gap-2 text-muted-foreground text-xs'>
        <Clock className='size-3.5' />
        <span>
          {t`Updated`} {formatDate(token.updatedAt, true)}
        </span>
      </div>
    </Link>
  );
}
