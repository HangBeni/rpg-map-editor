import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import { MapBackgroundPanel } from '@/components/pages/map/map-background-panel';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';

import { EditorSidePanel } from './editor-sidebar';
import { TileLibraryContent } from './tile-content';
import TokenContentLibary from './token-content-libary';

type DraggablesSidebarTabs = 'background' | 'tiles' | 'tokens';
const baseTabs = [
  {
    label: t`Tiles`,
    value: 'tiles',
  },
  {
    label: t`Tokens`,
    value: 'tokens',
  },
] as { label: string; value: DraggablesSidebarTabs }[];

export function DraggablesSidebar(
  props: Omit<
    React.ComponentProps<typeof TileLibraryContent>,
    'className' | 'scrollAreaClassName'
  > & {
    background?: {
      map: MapWithChunks;
    };
    canWrite: boolean;
    onOpenChange?: (open: boolean) => void;
    onSelectTokenTemplate?: (templateId: string) => void;
    open?: boolean;
    templates: TokenTemplateWithAsset[];
  }
) {
  const { t } = useLingui();
  const [activeTab, setActiveTab] = useState<DraggablesSidebarTabs>('tiles');
  const {
    background,
    canWrite,
    onOpenChange,
    onSelectTokenTemplate,
    open,
    templates,
    ...tileLibraryProps
  } = props;
  const tabs = background
    ? [
        {
          label: t`Background`,
          value: 'background' as const,
        },
        ...baseTabs,
      ]
    : baseTabs;

  return (
    <EditorSidePanel
      onOpenChange={onOpenChange}
      open={open}
      openOffsetClassName='md:right-83'
      side='right'
      storageKey='map_editor_right_panel_open'
      title={t`Library`}
      widthClassName='w-92'>
      <Tabs
        className='min-h-0 flex-1'
        onValueChange={(tab) => setActiveTab(tab as DraggablesSidebarTabs)}
        value={activeTab}>
        <TabsList className='w-full overflow-x-scroll *:min-w-max'>
          {tabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value='tiles'>
          <TileLibraryContent
            className='h-full'
            scrollAreaClassName='h-[calc(100svh-144px)]'
            {...tileLibraryProps}
          />
        </TabsContent>
        {background && (
          <TabsContent value='background' className='min-h-0 overflow-hidden'>
            <MapBackgroundPanel map={background.map} />
          </TabsContent>
        )}
        <TabsContent value='tokens'>
          <TokenContentLibary
            canWrite={canWrite}
            onSelectTemplate={onSelectTokenTemplate}
            templates={templates}
          />
        </TabsContent>
      </Tabs>
    </EditorSidePanel>
  );
}
