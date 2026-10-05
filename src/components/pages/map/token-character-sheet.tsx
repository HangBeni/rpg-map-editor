import { useLingui } from '@lingui/react/macro';
import {
  Backpack,
  BookOpen,
  Compass,
  Eye,
  PenBox,
  Sparkles,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';

import type { TokenSheetView } from '@/components/pages/token-template/metadata-section-tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import { normalizeTokenTemplateMetadata } from '@/db/schemas/token-template/metadata/validation';
import { cn } from '@/utils';
import { getPlacedTokenName } from '@/utils/token-instance';
import {
  tokenTypeAccentClasses,
  tokenTypeBadgeClasses,
} from '@/utils/token-sheet-styles';
import { iconPresets } from '@/utils/token-template';

interface TokenCharacterSheetProps {
  onClose: () => void;
  token: PlacedToken;
  setEdit?: (tokenId: string) => void;
}

export function TokenCharacterSheet({
  onClose,
  token,
  setEdit,
}: TokenCharacterSheetProps) {
  const { t } = useLingui();
  const [view, setView] = useState<TokenSheetView>('overview');
  const name = getPlacedTokenName(token);
  const metadata = normalizeTokenTemplateMetadata(token.metadata);
  const typeLabel = {
    character: t`Character`,
    npc: t`NPC`,
    monster: t`Monster`,
    neutral: t`Neutral`,
  }[metadata.type];
  const visibility = {
    public: t`Public`,
    hidden: t`Hidden`,
    gm_only: t`GM only`,
  }[token.visibility];
  const views = {
    overview: t`Full sheet`,
    customGroups: t`Attributes`,
    abilities: t`Abilities`,
    inventory: t`Inventory`,
    extras: t`Notes`,
  };
  const attributes = (
    <div className='grid min-w-0 content-start gap-4'>
      {metadata.customGroups.length ? (
        metadata.customGroups.map((group) => (
          <ReadSection
            key={group.id}
            title={group.name || t`Attributes`}
            icon={<Compass className='size-4' />}>
            <dl className='mt-3 grid grid-cols-2 gap-2'>
              {group.items.map((item) => (
                <div
                  key={item.id}
                  className='flex min-h-20 flex-col justify-between gap-2 border border-border p-3 text-center'>
                  <dt className='overflow-wrap-anywhere text-xs'>
                    {item.key || t`Attribute`}
                  </dt>
                  <dd className='overflow-wrap-anywhere font-folio-display text-[1.375rem] leading-[1.3] font-semibold whitespace-pre-wrap tabular-nums'>
                    {item.value || '—'}
                  </dd>
                </div>
              ))}
            </dl>
            {!group.items.length && (
              <p className='folio-empty min-h-24 border-t border-border py-4 text-[0.8125rem] leading-[1.7]'>{t`No attributes yet.`}</p>
            )}
          </ReadSection>
        ))
      ) : (
        <ReadSection
          title={t`Attributes`}
          icon={<Compass className='size-4' />}>
          <p className='folio-empty min-h-24 border-t border-border py-4 text-[0.8125rem] leading-[1.7]'>{t`Add groups for ability scores, skills, and combat stats.`}</p>
        </ReadSection>
      )}
    </div>
  );
  const abilities = (
    <ReadSection title={t`Abilities`} icon={<Sparkles className='size-4' />}>
      {metadata.abilities.length ? (
        metadata.abilities.map((ability) => (
          <article
            key={ability.id}
            className='folio-read-row grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-t border-border py-3'>
            <strong className='overflow-wrap-anywhere min-w-0 text-sm font-medium'>
              {ability.name || t`Unnamed ability`}
            </strong>
            <span className='overflow-wrap-anywhere max-w-32 text-sm tabular-nums'>
              {ability.bonus}
            </span>
            {ability.description && (
              <p className='overflow-wrap-anywhere col-span-full text-[0.8125rem] leading-[1.7] whitespace-pre-wrap'>
                {ability.description}
              </p>
            )}
          </article>
        ))
      ) : (
        <p className='folio-empty min-h-24 border-t border-border py-4 text-[0.8125rem] leading-[1.7]'>{t`No abilities yet. Add attacks, spells, or features.`}</p>
      )}
    </ReadSection>
  );
  const inventory = (
    <ReadSection title={t`Inventory`} icon={<Backpack className='size-4' />}>
      {metadata.inventory.length ? (
        metadata.inventory.map((item) => (
          <article
            key={item.id}
            className='folio-read-row grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-t border-border py-3'>
            <strong className='overflow-wrap-anywhere min-w-0 text-sm font-medium'>
              {item.name || t`Unnamed item`}
            </strong>
            <span className='overflow-wrap-anywhere max-w-32 text-sm tabular-nums'>
              ×{item.quantity}
            </span>
            {item.notes && (
              <p className='overflow-wrap-anywhere col-span-full text-[0.8125rem] leading-[1.7] whitespace-pre-wrap'>
                {item.notes}
              </p>
            )}
          </article>
        ))
      ) : (
        <p className='folio-empty min-h-24 border-t border-border py-4 text-[0.8125rem] leading-[1.7]'>{t`No equipment recorded.`}</p>
      )}
    </ReadSection>
  );
  const notes = (
    <div className='folio-column grid min-w-0 content-start gap-4'>
      <ReadSection
        title={t`Description`}
        icon={<BookOpen className='size-4' />}>
        <p className='py-3 text-sm leading-7 wrap-anywhere whitespace-pre-wrap'>
          {token.template.description?.trim() || '—'}
        </p>
      </ReadSection>
      <ReadSection
        title={t`Notes & traits`}
        icon={<BookOpen className='size-4' />}>
        <p className='min-h-40 py-3 text-sm leading-7 wrap-anywhere whitespace-pre-wrap'>
          {metadata.extras.notes.trim() || '—'}
        </p>
        {!!metadata.extras.tags.length && (
          <div className='flex flex-wrap gap-2 border-t pt-3'>
            {metadata.extras.tags.map((tag, index) => (
              <Badge
                key={`${tag}-${index}`}
                variant='outline'
                className='max-w-full wrap-anywhere whitespace-normal'>
                {tag}
              </Badge>
            ))}
          </div>
        )}
      </ReadSection>
    </div>
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}>
      <DialogContent className='character-folio folio-dialog group/folio @container flex h-[calc(100svh-1rem)] max-h-[calc(100svh-1rem)] max-w-[calc(100%-1rem)] min-w-0 flex-col gap-0 overflow-hidden bg-muted p-0 font-folio-body text-folio-ink [--folio-accent:var(--foreground)] sm:h-[min(90svh,58rem)] sm:max-w-6xl'>
        <DialogHeader className='sr-only'>
          <DialogTitle>{t`${name} character sheet`}</DialogTitle>
          <DialogDescription>{t`Read-only details for this placed token.`}</DialogDescription>
        </DialogHeader>
        <header
          className={cn(
            'folio-dialog-header flex flex-wrap items-center gap-4 border-b-[3px] border-double border-folio-rule bg-card p-4 pr-12',
            tokenTypeAccentClasses
          )}
          data-token-type={metadata.type}>
          <div
            className='folio-avatar flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-[3px] border-double border-folio-rule bg-folio-soft text-2xl'
            aria-hidden='true'>
            {token.template.iconAsset?.url ? (
              <img
                src={token.template.iconAsset.url}
                alt=''
                className='h-full w-full object-cover'
              />
            ) : (
              iconPresets.find((preset) => preset.id === metadata.iconPreset)
                ?.value
            )}
          </div>
          <div className='min-w-0 flex-1'>
            <h2 className='font-folio-display text-[clamp(1.5rem,3vw,2rem)] leading-[1.2] font-semibold'>
              {name}
            </h2>
            <div className='mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
              <Badge
                variant='outline'
                className={cn(tokenTypeBadgeClasses)}
                data-token-type={metadata.type}>
                {typeLabel}
              </Badge>
              <span className='inline-flex items-center gap-1'>
                <Eye className='size-3' />
                {visibility}
              </span>
            </div>
            {token.nameOverride && (
              <p className='mt-2 text-xs wrap-anywhere text-muted-foreground'>{t`Template: ${token.template.name}`}</p>
            )}
          </div>
        </header>
        <div className='folio-dialog-body min-h-0 flex-1 overflow-y-auto p-4'>
          <dl className='folio-facts grid grid-cols-2 gap-2 @lg:grid-cols-4'>
            <Fact
              label={t`Movement`}
              value={
                metadata.stepCount == null ? '—' : String(metadata.stepCount)
              }
            />
            <Fact
              label={t`Size in cells`}
              value={`${metadata.gridSize} × ${metadata.gridSize}`}
            />
            <Fact label={t`Position`} value={`${token.posX}, ${token.posY}`} />
            <Fact label={t`Facing`} value={`${token.rotation}°`} />
          </dl>
          <Tabs
            value={view}
            onValueChange={(next) => setView(next as TokenSheetView)}
            className='folio-tabs mt-4 gap-4'>
            <TabsList
              className='folio-tabs-list flex h-auto w-full flex-wrap justify-start gap-1 rounded-none bg-transparent p-0'
              aria-label={t`Sheet sections`}>
              {Object.entries(views).map(([value, label]) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className='folio-tab h-auto min-h-10 max-w-full flex-[0_1_auto] rounded-sm border border-transparent px-3 py-2 shadow-none transition-none data-[state=active]:border-folio-rule data-[state=active]:bg-folio-paper data-[state=active]:text-folio-ink [&>svg]:max-[39.999rem]:hidden'>
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent
              value='overview'
              className='folio-columns grid grid-cols-[minmax(0,1fr)] items-start gap-4 @min-[58rem]:grid-cols-[minmax(0,0.95fr)_minmax(0,1.15fr)_minmax(0,0.9fr)]'>
              {attributes}
              <div className='folio-column grid min-w-0 content-start gap-4'>
                {abilities}
                {inventory}
              </div>
              {notes}
            </TabsContent>
            <TabsContent
              value='customGroups'
              className='folio-focused mx-auto w-full max-w-4xl'>
              {attributes}
            </TabsContent>
            <TabsContent
              value='abilities'
              className='folio-focused mx-auto w-full max-w-4xl'>
              {abilities}
            </TabsContent>
            <TabsContent
              value='inventory'
              className='folio-focused mx-auto w-full max-w-4xl'>
              {inventory}
            </TabsContent>
            <TabsContent
              value='extras'
              className='folio-focused mx-auto w-full max-w-4xl'>
              {notes}
            </TabsContent>
          </Tabs>
        </div>
        <footer className='folio-savebar sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-foreground'>
          <Button
            type='button'
            variant='ghost'
            onClick={onClose}>{t`Close`}</Button>
          {setEdit && (
            <Button type='button' onClick={() => setEdit(token.id)}>
              <PenBox />
              {t`Edit sheet`}
            </Button>
          )}
        </footer>
      </DialogContent>
    </Dialog>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className='folio-fact grid gap-1 rounded-folio-panel border border-folio-rule bg-folio-paper p-3 text-center'>
      <dt className='text-[0.6875rem]'>{label}</dt>
      <dd className='overflow-wrap-anywhere font-folio-display text-xl leading-[1.4] font-semibold tabular-nums'>
        {value}
      </dd>
    </div>
  );
}
function ReadSection({
  children,
  icon,
  title,
}: {
  children: ReactNode;
  icon: ReactNode;
  title: string;
}) {
  return (
    <section className='folio-panel group/panel @container min-w-0 rounded-folio-panel border border-folio-rule bg-folio-paper p-4 text-folio-ink shadow-[inset_0_0_0_3px_var(--color-folio-paper),inset_0_0_0_4px_var(--border)]'>
      <header className='folio-section-heading flex flex-col items-start gap-2 pb-4 @lg:flex-row @lg:justify-between'>
        <h2 className='overflow-wrap-anywhere [&>svg]: flex min-w-0 items-center gap-2 font-folio-display text-folio-heading leading-[1.4] font-semibold not-italic'>
          {icon}
          {title}
        </h2>
      </header>
      {children}
    </section>
  );
}
