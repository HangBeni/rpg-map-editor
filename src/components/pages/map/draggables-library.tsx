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
    playMode?: boolean;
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

  const baseTabs: { label: string; value: DraggablesSidebarTabs }[] = [
    { label: t`Visible tiles`, value: 'tiles' },
    { label: t`Tokens`, value: 'tokens' },
    { label: t`Background`, value: 'background' },
  ];

  const {
    playMode = false,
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
        value={playMode ? 'tokens' : activeTab}>
        <TabsList className='w-full overflow-hidden rounded-none *:min-w-max'>
          {baseTabs
            .filter((tab) => !playMode || tab.value === 'tokens')
            .map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value}>
                {tab.label}
              </TabsTrigger>
            ))}
        </TabsList>
        {!playMode ? (
          <>
            <TabsContent value='tiles' className='min-h-0 overflow-auto'>
              <TileLibraryContent
                className='h-full'
                scrollAreaClassName='h-full'
                {...tileLibraryProps}
              />
            </TabsContent>
            <TabsContent value='background' className='min-h-0 overflow-hidden'>
              {background ? (
                <MapBackgroundPanel map={background.map} />
              ) : (
                t`No background available`
              )}
            </TabsContent>
          </>
        ) : null}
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
