import { Trans, useLingui } from '@lingui/react/macro';
import {
  Backpack,
  BookOpen,
  Compass,
  Eye,
  Footprints,
  MapPin,
  NotebookText,
  PenBox,
  RotateCw,
  Sparkles,
  Swords,
  Tags,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import { normalizeTokenTemplateMetadata } from '@/db/schemas/token-template/metadata/validation';
import { cn } from '@/utils';
import { getPlacedTokenName } from '@/utils/token-instance';
import {
  tokenTypeBadgeClasses,
  tokenTypeEditorAccentClasses,
  tokenTypeEditorRailClasses,
  tokenTypeEditorSurfaceClasses,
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
  const name = getPlacedTokenName(token);
  const metadata = normalizeTokenTemplateMetadata(token.metadata);
  const tokenType = metadata.type;
  const abilities = metadata.abilities.filter(
    (ability) =>
      ability.name.trim() || ability.bonus.trim() || ability.description.trim()
  );
  const inventory = metadata.inventory.filter(
    (item) => item.name.trim() || item.notes.trim()
  );
  const customGroups = metadata.customGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.key.trim() || item.value.trim()),
    }))
    .filter((group) => group.items.length > 0);
  const notes = metadata.extras.notes.trim();
  const tags = metadata.extras.tags.filter((tag) => tag.trim());
  const hasDetails =
    Boolean(token.template.description?.trim()) ||
    abilities.length > 0 ||
    inventory.length > 0 ||
    customGroups.length > 0 ||
    Boolean(notes) ||
    tags.length > 0;
  const iconAssetUrl = token.template.iconAsset?.url;
  const presetIcon = iconPresets.find(
    (preset) => preset.id === metadata.iconPreset
  );
  const visibilityLabel = {
    public: t`Public`,
    hidden: t`Hidden`,
    gm_only: t`GM only`,
  }[token.visibility];
  const tokenTypeLabel = {
    character: t`Character`,
    npc: t`NPC`,
    monster: t`Monster`,
    neutral: t`Neutral`,
  }[tokenType];

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}>
      <DialogContent className='flex h-[calc(100svh-1rem)] max-h-[calc(100svh-1rem)] max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden border-border bg-background p-0 text-foreground sm:h-auto sm:max-h-[min(90svh,56rem)] sm:max-w-4xl'>
        <DialogHeader className='sr-only'>
          <DialogTitle>{t`${name} character sheet`}</DialogTitle>
          <DialogDescription>
            {t`Read-only details for this placed token.`}
          </DialogDescription>
        </DialogHeader>

        <header
          className={cn(
            'relative shrink-0 overflow-hidden border-b bg-linear-to-br from-card via-card to-muted/35 px-4 py-4 pr-12 sm:px-6 sm:py-5',
            tokenTypeEditorSurfaceClasses
          )}
          data-token-type={tokenType}>
          <span
            className={cn(
              'absolute inset-y-0 left-0 w-1.5',
              tokenTypeEditorRailClasses
            )}
            data-token-type={tokenType}
          />
          <div className='flex min-w-0 items-start gap-4'>
            <div
              className={cn(
                'flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-background/80 text-2xl shadow-sm sm:size-16',
                tokenTypeEditorAccentClasses
              )}
              data-token-type={tokenType}>
              {iconAssetUrl ? (
                <img
                  alt=''
                  className='size-full object-cover'
                  src={iconAssetUrl}
                />
              ) : (
                (presetIcon?.value ?? <Swords className='size-6' />)
              )}
            </div>
            <div className='min-w-0 flex-1'>
              <div className='flex flex-wrap items-center gap-2'>
                <h2 className='min-w-0 truncate font-semibold font-serif text-2xl tracking-tight sm:text-3xl'>
                  {name}
                </h2>
                <Badge
                  className={cn(
                    'shrink-0 text-[10px] uppercase tracking-wider',
                    tokenTypeBadgeClasses
                  )}
                  data-token-type={tokenType}
                  variant='outline'>
                  {tokenTypeLabel}
                </Badge>
              </div>
              {token.nameOverride ? (
                <p className='mt-1 truncate text-muted-foreground text-xs'>
                  <Trans>Template: {token.template.name}</Trans>
                </p>
              ) : null}
              <div className='mt-3 flex flex-wrap items-center gap-2'>
                <Badge className='gap-1.5' variant='secondary'>
                  <Eye className='size-3' />
                  {visibilityLabel}
                </Badge>
              </div>
            </div>
          </div>
          {setEdit && (
            <Button type='button' onClick={() => setEdit(token.id)}>
              <PenBox />
              <Trans>Edit</Trans>
            </Button>
          )}
        </header>

        <div className='min-h-0 flex-1 overflow-y-auto'>
          <div className='grid gap-4 p-4 sm:p-6'>
            <section
              aria-label={t`At a glance`}
              className='grid grid-cols-3 gap-px overflow-hidden rounded-lg border bg-border'>
              <Fact
                icon={<Footprints className='size-4' />}
                label={t`Movement`}
                value={t`${metadata.stepCount ?? 30} steps`}
              />
              <Fact
                icon={<MapPin className='size-4' />}
                label={t`Position`}
                value={`${token.posX}, ${token.posY}`}
              />
              <Fact
                icon={<RotateCw className='size-4' />}
                label={t`Facing`}
                value={`${token.rotation}°`}
              />
            </section>

            {token.template.description?.trim() ? (
              <SheetSection
                icon={<BookOpen className='size-4' />}
                title={t`Description`}>
                <p className='whitespace-pre-wrap text-sm leading-6'>
                  {token.template.description}
                </p>
              </SheetSection>
            ) : null}

            {customGroups.map((group) => (
              <SheetSection
                icon={<Compass className='size-4' />}
                key={group.id}
                title={group.name || t`Details`}>
                {group.items.length > 0 ? (
                  <dl className='grid gap-px overflow-hidden rounded-md border bg-border sm:grid-cols-2'>
                    {group.items.map((item) => (
                      <div
                        className='grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 bg-card px-3 py-2.5'
                        key={item.id}>
                        <dt className='truncate text-muted-foreground text-xs'>
                          {item.key || t`Value`}
                        </dt>
                        <dd className='max-w-48 text-right font-semibold text-sm'>
                          {item.value || '—'}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </SheetSection>
            ))}

            {abilities.length > 0 ? (
              <SheetSection
                icon={<Sparkles className='size-4' />}
                title={t`Abilities`}>
                <div className='grid gap-3 md:grid-cols-2'>
                  {abilities.map((ability) => (
                    <article
                      className='rounded-md border bg-card/65 px-3 py-3'
                      key={ability.id}>
                      <div className='flex items-start justify-between gap-3'>
                        <h4 className='font-semibold text-sm'>
                          {ability.name || t`Unnamed ability`}
                        </h4>
                        {ability.bonus ? (
                          <Badge
                            className={cn(
                              'shrink-0 font-mono',
                              tokenTypeEditorAccentClasses
                            )}
                            data-token-type={tokenType}
                            variant='outline'>
                            {ability.bonus}
                          </Badge>
                        ) : null}
                      </div>
                      {ability.description ? (
                        <p className='mt-2 whitespace-pre-wrap text-muted-foreground text-xs leading-5'>
                          {ability.description}
                        </p>
                      ) : null}
                    </article>
                  ))}
                </div>
              </SheetSection>
            ) : null}

            {inventory.length > 0 ? (
              <SheetSection
                icon={<Backpack className='size-4' />}
                title={t`Inventory`}>
                <div className='overflow-hidden rounded-md border'>
                  {inventory.map((item) => (
                    <article
                      className='grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 border-b px-3 py-3 last:border-b-0'
                      key={item.id}>
                      <h4 className='font-medium text-sm'>
                        {item.name || t`Unnamed item`}
                      </h4>
                      <Badge className='font-mono' variant='secondary'>
                        ×{item.quantity}
                      </Badge>
                      {item.notes ? (
                        <p className='col-span-full mt-1 whitespace-pre-wrap text-muted-foreground text-xs leading-5'>
                          {item.notes}
                        </p>
                      ) : null}
                    </article>
                  ))}
                </div>
              </SheetSection>
            ) : null}

            {notes ? (
              <SheetSection
                icon={<NotebookText className='size-4' />}
                title={t`Notes`}>
                <p className='whitespace-pre-wrap text-sm leading-6'>{notes}</p>
              </SheetSection>
            ) : null}

            {tags.length > 0 ? (
              <SheetSection icon={<Tags className='size-4' />} title={t`Tags`}>
                <div className='flex flex-wrap gap-2'>
                  {tags.map((tag) => (
                    <Badge key={tag} variant='outline'>
                      {tag}
                    </Badge>
                  ))}
                </div>
              </SheetSection>
            ) : null}

            {!hasDetails ? (
              <div className='grid min-h-48 place-items-center rounded-lg border border-dashed bg-muted/20 px-6 text-center'>
                <div>
                  <BookOpen className='mx-auto size-7 text-muted-foreground' />
                  <h3 className='mt-3 font-semibold text-sm'>
                    <Trans>No character details yet</Trans>
                  </h3>
                  <p className='mt-1 max-w-sm text-muted-foreground text-xs leading-5'>
                    <Trans>
                      Add abilities, inventory, custom groups, or notes in the
                      token editor.
                    </Trans>
                  </p>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Fact({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className='min-w-0 bg-card px-2 py-3 text-center sm:px-4'>
      <div className='mx-auto flex w-fit items-center gap-1.5 text-muted-foreground'>
        {icon}
        <span className='hidden font-medium text-[10px] uppercase tracking-wider sm:inline'>
          {label}
        </span>
      </div>
      <p className='mt-1 truncate font-semibold text-sm' title={value}>
        {value}
      </p>
      <span className='mt-0.5 block truncate text-[9px] text-muted-foreground uppercase tracking-wider sm:hidden'>
        {label}
      </span>
    </div>
  );
}

function SheetSection({
  children,
  icon,
  title,
}: {
  children: ReactNode;
  icon: ReactNode;
  title: string;
}) {
  return (
    <section className='overflow-hidden rounded-lg border bg-card/35'>
      <header className='flex items-center gap-2 border-b bg-muted/30 px-3 py-2.5'>
        <span className='text-muted-foreground'>{icon}</span>
        <h3 className='font-semibold text-xs uppercase tracking-[0.12em]'>
          {title}
        </h3>
      </header>
      <div className='p-3 sm:p-4'>{children}</div>
    </section>
  );
}
