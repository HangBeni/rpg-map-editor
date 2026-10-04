import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { Link, useRouteContext } from '@tanstack/react-router';
import { Clock, Image as ImageIcon } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';
import { cn, timeAgo } from '@/utils';
import { tokenTypePanelClasses } from '@/utils/token-sheet-styles';

export function TokenCard({ token }: { token: TokenTemplateWithAsset }) {
  const { i18n } = useLingui();
  const { auth } = useRouteContext({ from: '/_protected' });
  const isMine = token.createdBy === auth?.user.id;
  const hasImageIcon =
    token.iconAsset?.url &&
    token.iconAsset?.mimeType?.toLowerCase().startsWith('image/');
  const updated = timeAgo(token.updatedAt, i18n.locale);

  const typeLabels = {
    character: t`Character`,
    monster: t`Monster`,
    neutral: t`Neutral`,
    npc: t`NPC`,
  } as const;
  const type = token.metadata?.type;

  return (
    <Link
      aria-label={`${t`Open token`}: ${token.name}`}
      className={cn(
        'group relative block overflow-hidden rounded-xl border border-border/70 bg-card/60 p-3 transition-colors hover:border-primary/50 hover:bg-card',
        tokenTypePanelClasses
      )}
      data-token-type={type}
      params={{ id: token.id }}
      to='/token/$id'>
      <div className='flex items-center gap-3'>
        <div className='flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/50 bg-background/60'>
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
        <div className='min-w-0 flex-1'>
          <h3 className='truncate text-sm font-semibold'>{token.name}</h3>
          <div className='mt-1 flex flex-wrap items-center gap-1'>
            {type && typeLabels[type] ? (
              <Badge variant='outline'>{typeLabels[type]}</Badge>
            ) : null}
            {isMine ? (
              <Badge variant='active'>{t`Mine`}</Badge>
            ) : token.public ? (
              <Badge variant='secondary'>{t`Public`}</Badge>
            ) : null}
          </div>
        </div>
      </div>
      <p className='mt-3 flex items-center gap-1 text-xs text-muted-foreground'>
        <Clock className='size-3' />
        {t`Updated ${updated}`}
      </p>
    </Link>
  );
}
