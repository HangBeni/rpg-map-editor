import { useLingui } from '@lingui/react/macro';
import { LayoutDashboard } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { FormErrorMap } from '@/utils/token-sheet-types';
import { hasSectionError } from '@/utils/token-sheet-types';
import { type SheetSection, sectionOptions } from '@/utils/token-template';

import { AbilitiesSection } from './abilities-section';
import { CustomGroupsSection } from './custom-groups-section';
import { ExtrasSection } from './extras-section';
import { InventorySection } from './inventory-section';

export type TokenMetadataFormApi = Parameters<
  typeof InventorySection
>[0]['form'];
export type TokenSheetView = SheetSection | 'overview';

export function MetadataSectionTabs({
  activeSection,
  form,
  setActiveSection,
}: {
  activeSection: TokenSheetView;
  form: TokenMetadataFormApi;
  setActiveSection: Dispatch<SetStateAction<TokenSheetView>>;
}) {
  const { t } = useLingui();
  const labels = {
    inventory: t`Inventory`,
    abilities: t`Abilities`,
    customGroups: t`Attributes`,
    extras: t`Notes`,
  };
  return (
    <form.Subscribe
      selector={(state) => [state.values.metadata, state.errors[0]] as const}>
      {([metadata, error]) => {
        const errors = error as FormErrorMap | undefined;
        const counts = {
          inventory: metadata.inventory.length,
          abilities: metadata.abilities.length,
          customGroups: metadata.customGroups.length,
          extras: metadata.extras.tags.length,
        };
        const section = (value: SheetSection) => {
          switch (value) {
            case 'inventory':
              return <InventorySection form={form} tokenType={metadata.type} />;
            case 'abilities':
              return <AbilitiesSection form={form} tokenType={metadata.type} />;
            case 'customGroups':
              return (
                <CustomGroupsSection form={form} tokenType={metadata.type} />
              );
            case 'extras':
              return <ExtrasSection form={form} tokenType={metadata.type} />;
          }
        };
        return (
          <Tabs
            value={activeSection}
            onValueChange={(value) => setActiveSection(value as TokenSheetView)}
            className='folio-tabs mt-4 gap-4'>
            <TabsList
              className='folio-tabs-list flex h-auto w-full flex-wrap justify-start gap-1 rounded-none bg-transparent p-0'
              aria-label={t`Sheet sections`}>
              <TabsTrigger
                value='overview'
                className='folio-tab h-auto min-h-10 max-w-full flex-[0_1_auto] rounded-sm border border-transparent px-3 py-2 shadow-none transition-none data-[state=active]:border-folio-rule data-[state=active]:bg-folio-paper data-[state=active]:text-folio-ink [&>svg]:max-[39.999rem]:hidden'>
                <LayoutDashboard />
                {t`Full sheet`}
              </TabsTrigger>
              {sectionOptions.map(({ value, icon: Icon }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className='folio-tab h-auto min-h-10 max-w-full flex-[0_1_auto] rounded-sm border border-transparent px-3 py-2 shadow-none transition-none data-[state=active]:border-folio-rule data-[state=active]:bg-folio-paper data-[state=active]:text-folio-ink [&>svg]:max-[39.999rem]:hidden'
                  aria-invalid={hasSectionError(errors, value) || undefined}>
                  <Icon />
                  <span>{labels[value]}</span>
                  <span className='folio-tab-count text-[0.6875rem] tabular-nums max-[39.999rem]:hidden'>
                    {counts[value]}
                  </span>
                  {hasSectionError(errors, value) && (
                    <span
                      className='text-destructive'
                      aria-label={t`Check this section`}>
                      !
                    </span>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent
              value='overview'
              className='folio-columns grid grid-cols-[minmax(0,1fr)] items-start gap-4 @min-[58rem]:grid-cols-[minmax(0,0.95fr)_minmax(0,1.15fr)_minmax(0,0.9fr)]'>
              <div className='folio-column grid min-w-0 content-start gap-4'>
                {section('customGroups')}
              </div>
              <div className='folio-column grid min-w-0 content-start gap-4'>
                {section('abilities')}
                {section('inventory')}
              </div>
              <div className='folio-column grid min-w-0 content-start gap-4'>
                {section('extras')}
              </div>
            </TabsContent>
            {sectionOptions.map(({ value }) => (
              <TabsContent
                key={value}
                value={value}
                className='folio-focused mx-auto w-full max-w-4xl'>
                {section(value)}
              </TabsContent>
            ))}
          </Tabs>
        );
      }}
    </form.Subscribe>
  );
}
