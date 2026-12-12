import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { Link, useRouteContext } from '@tanstack/react-router';
import { Clock } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { getTokenTemplateLabel } from '@/db/schemas/token-template/metadata/validation';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';
import { cn, timeAgo } from '@/utils';
import { tokenTypeBadgeClasses } from '@/utils/token-sheet-styles';
import { getTypeOption, iconPresets } from '@/utils/token-template';

export function TokenCard({ token }: { token: TokenTemplateWithAsset }) {
  const { i18n } = useLingui();
  const { auth } = useRouteContext({ from: '/_protected' });
  const isMine = token.createdBy === auth?.user.id;
  const hasImageIcon =
    token.iconAsset?.url &&
    token.iconAsset?.mimeType?.toLowerCase().startsWith('image/');
  const updated = timeAgo(token.updatedAt, i18n.locale);

  const type = token.metadata.type;
  const preset = iconPresets.find(
    (item) => item.id === token.metadata.iconPreset
  );
  const TypeIcon = getTypeOption(type).icon;

  return (
    <Link
      aria-label={`${t`Open token`}: ${token.name}`}
      className='pxl-token-template pxl-frame flex min-w-0 items-center gap-3 p-3 transition-colors'
      data-token-type={type}
      params={{ id: token.id }}
      to='/token/$id'>
      <div
        data-token-type={type}
        className={cn(
          'flex size-16 shrink-0 items-center justify-center overflow-hidden border text-2xl',
          tokenTypeBadgeClasses
        )}>
        {hasImageIcon ? (
          <img
            alt=''
            className='size-full object-cover'
            src={token.iconAsset?.url ?? undefined}
          />
        ) : preset ? (
          <span aria-hidden>{preset.value}</span>
        ) : (
          <TypeIcon className='size-7' aria-hidden />
        )}
      </div>
      <div className='min-w-0 flex-1'>
        <h3 className='truncate text-base font-semibold' title={token.name}>
          {token.name}
        </h3>
        <div className='my-1 flex flex-wrap items-center gap-1'>
          <Badge variant='outline'>{getTokenTemplateLabel(type)}</Badge>
          {isMine ? (
            <Badge variant='active'>{t`Mine`}</Badge>
          ) : token.public ? (
            <Badge variant='secondary'>{t`Public`}</Badge>
          ) : (
            <Badge variant='outline'>{t`Shared`}</Badge>
          )}
        </div>
        <p className='flex items-center gap-1 text-xs text-muted-foreground'>
          <Clock aria-hidden className='size-3' />
          {t`Updated ${updated}`}
        </p>
      </div>
    </Link>
  );
}
