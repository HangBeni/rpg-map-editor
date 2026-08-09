import { Trans } from '@lingui/react/macro';
import type { Dispatch, SetStateAction } from 'react';

import { AbilitiesSection } from '@/components/pages/token-template/abilities-section';
import { CustomGroupsSection } from '@/components/pages/token-template/custom-groups-section';
import { ExtrasSection } from '@/components/pages/token-template/extras-section';
import { InventorySection } from '@/components/pages/token-template/inventory-section';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/utils';
import {
  tokenTypeEditorAccentClasses,
  tokenTypeEditorSurfaceClasses,
} from '@/utils/token-sheet-styles';
import type { FormErrorMap } from '@/utils/token-sheet-types';
import { hasSectionError } from '@/utils/token-sheet-types';
import { type SheetSection, sectionOptions } from '@/utils/token-template';

export type TokenMetadataFormApi = Parameters<
  typeof InventorySection
>[0]['form'];

type MetadataSectionTabsLayout = 'dialog' | 'page' | 'sheet';

export function MetadataSectionTabs({
  activeSection,
  form,
  layout = 'page',
  setActiveSection,
}: {
  activeSection: SheetSection;
  form: TokenMetadataFormApi;
  layout?: MetadataSectionTabsLayout;
  setActiveSection: Dispatch<SetStateAction<SheetSection>>;
}) {
  return (
    <form.Subscribe selector={(state) => state.values.metadata.type}>
      {(tokenType) => (
        <section className='mx-auto w-full max-w-7xl'>
          <form.Subscribe
            selector={(state) => state.errors[0] as FormErrorMap | undefined}>
            {(errors) => (
              <Tabs
                className={cn(
                  'gap-3',
                  layout === 'page' &&
                    'lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start'
                )}
                onValueChange={(value) =>
                  setActiveSection(value as SheetSection)
                }
                value={activeSection}>
                <TabsList
                  className={cn(
                    'grid h-auto! w-full grid-cols-1 gap-2 rounded-lg border bg-linear-to-br from-card via-card to-muted/40 p-2 shadow-sm',
                    layout === 'dialog' && 'sm:grid-cols-2',
                    layout === 'page' &&
                      'md:grid-cols-2 lg:sticky lg:top-4 lg:flex lg:flex-col lg:items-stretch lg:p-3',
                    tokenTypeEditorSurfaceClasses
                  )}
                  data-token-type={tokenType}>
                  {sectionOptions.map((section) => {
                    const SectionIcon = section.icon;
                    const hasErrors = hasSectionError(errors, section.value);
                    return (
                      <TabsTrigger
                        aria-invalid={hasErrors || undefined}
                        data-token-type={tokenType}
                        className={cn(
                          'h-auto w-full min-w-0 justify-start gap-2 rounded-md border border-transparent bg-background/55 px-2 py-2 text-left text-muted-foreground shadow-xs hover:bg-accent hover:text-accent-foreground data-[state=active]:border-border data-[state=active]:bg-background data-[state=active]:text-foreground sm:px-3',
                          layout === 'page' && 'lg:h-14',
                          hasErrors &&
                            'border-destructive/80 text-destructive hover:border-destructive hover:text-destructive data-[state=active]:border-destructive data-[state=active]:text-destructive'
                        )}
                        key={section.value}
                        type='button'
                        value={section.value}>
                        <span
                          className={cn(
                            'flex size-8 shrink-0 items-center justify-center rounded-md border',
                            tokenTypeEditorAccentClasses,
                            hasErrors &&
                              'border-destructive/60 bg-destructive/10 text-destructive'
                          )}
                          data-token-type={tokenType}>
                          <SectionIcon className='size-4' />
                        </span>
                        <span className='min-w-0 flex-1'>
                          <span className='block truncate text-xs sm:text-sm'>
                            <SectionLabel section={section.value} />
                          </span>
                        </span>
                        <span className='inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md border bg-muted/70 px-1.5 font-semibold text-muted-foreground text-xs tabular-nums'>
                          <SectionCount form={form} section={section.value} />
                        </span>
                      </TabsTrigger>
                    );
                  })}
                </TabsList>

                <div
                  className={cn(
                    'rounded-lg border bg-linear-to-br from-card via-card to-muted/30 p-3 shadow-sm sm:p-4',
                    layout === 'page' && 'lg:min-h-136 lg:p-5',
                    tokenTypeEditorSurfaceClasses
                  )}
                  data-token-type={tokenType}>
                  <TabsContent value='inventory'>
                    <InventorySection form={form} tokenType={tokenType} />
                  </TabsContent>
                  <TabsContent value='abilities'>
                    <AbilitiesSection form={form} tokenType={tokenType} />
                  </TabsContent>
                  <TabsContent value='customGroups'>
                    <CustomGroupsSection form={form} tokenType={tokenType} />
                  </TabsContent>
                  <TabsContent value='extras'>
                    <ExtrasSection form={form} tokenType={tokenType} />
                  </TabsContent>
                </div>
              </Tabs>
            )}
          </form.Subscribe>
        </section>
      )}
    </form.Subscribe>
  );
}

function SectionCount({
  form,
  section,
}: {
  form: TokenMetadataFormApi;
  section: SheetSection;
}) {
  switch (section) {
    case 'abilities':
      return (
        <form.AppField name='metadata.abilities' mode='array'>
          {(field) => field.state.value.length}
        </form.AppField>
      );
    case 'customGroups':
      return (
        <form.AppField name='metadata.customGroups' mode='array'>
          {(field) => field.state.value.length}
        </form.AppField>
      );
    case 'extras':
      return (
        <form.AppField name='metadata.extras.tags' mode='array'>
          {(field) => field.state.value.length}
        </form.AppField>
      );
    case 'inventory':
      return (
        <form.AppField name='metadata.inventory' mode='array'>
          {(field) => field.state.value.length}
        </form.AppField>
      );
  }
}

function SectionLabel({ section }: { section: SheetSection }) {
  switch (section) {
    case 'abilities':
      return <Trans>Abilities</Trans>;
    case 'customGroups':
      return <Trans>Custom Groups</Trans>;
    case 'extras':
      return <Trans>Extras</Trans>;
    case 'inventory':
      return <Trans>Inventory</Trans>;
  }
}
