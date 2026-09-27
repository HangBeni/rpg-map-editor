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

export function DraggablesSidebar(
  props: Omit<
    React.ComponentProps<typeof TileLibraryContent>,
    'className' | 'scrollAreaClassName'
  > & {
    background?: {
      map: MapWithChunks;
    };
    canPlaceToken: boolean;
    onOpenChange?: (open: boolean) => void;
    onSelectTokenTemplate?: (templateId: string) => void;
    open?: boolean;
    templates: TokenTemplateWithAsset[];
  }
) {
  const { t } = useLingui();
  const [activeTab, setActiveTab] = useState<DraggablesSidebarTabs>('tokens');
  // Defined in the component so labels re-render on language change.
  const baseTabs: { label: string; value: DraggablesSidebarTabs }[] = [
    { label: t`Visible tiles`, value: 'tiles' },
    { label: t`Tokens`, value: 'tokens' },
    { label: t`Background`, value: 'background' },
  ];
  const {
    background,
    canPlaceToken,
    onOpenChange,
    onSelectTokenTemplate,
    open,
    templates,
    ...tileLibraryProps
  } = props;

  return (
    <EditorSidePanel
      onOpenChange={onOpenChange}
      open={open}
      side='right'
      storageKey='map_editor_right_panel_open'
      title={t`Library`}
      widthClassName='w-92'>
      <Tabs
        className='min-h-0 flex-1'
        onValueChange={(tab) => setActiveTab(tab as DraggablesSidebarTabs)}
        value={activeTab}>
        <TabsList className='w-full overflow-x-scroll rounded-none *:min-w-max'>
          {baseTabs
            .filter((tab) => tab.value !== 'background' || !!background)
            .map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value}>
                {tab.label}
              </TabsTrigger>
            ))}
        </TabsList>
        <TabsContent value='tiles' className='min-h-0 overflow-auto'>
          <TileLibraryContent
            className='h-full'
            scrollAreaClassName='h-full'
            {...tileLibraryProps}
          />
        </TabsContent>
        {background && (
          <TabsContent value='background' className='min-h-0 overflow-hidden'>
            <MapBackgroundPanel map={background.map} />
          </TabsContent>
        )}
        <TabsContent value='tokens' className='min-h-0 overflow-auto'>
          <TokenContentLibary
            canPlaceToken={canPlaceToken}
            onSelectTemplate={onSelectTokenTemplate}
            templates={templates}
          />
        </TabsContent>
      </Tabs>
    </EditorSidePanel>
  );
}
