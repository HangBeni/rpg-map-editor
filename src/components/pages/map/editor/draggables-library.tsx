import { useLingui } from '@lingui/react/macro';
import { Image, Layers, Users } from 'lucide-react';

import { MapBackgroundPanel } from '@/components/pages/map/tiles/map-background-panel';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { MapWithChunks } from '@/db/schemas/map/validation';

import { TileLibraryContent } from '../tiles/tile-content';
import TokenContentLibary from '../tokens/token-content-libary';
import { EditorSidePanel } from './editor-sidebar';

export type DraggablesSidebarTab = 'background' | 'tiles' | 'tokens';

export function DraggablesSidebar(
  props: Omit<
    React.ComponentProps<typeof TileLibraryContent>,
    'className' | 'scrollAreaClassName'
  > & {
    activeTab: DraggablesSidebarTab;
    playMode?: boolean;
    background?: {
      map: MapWithChunks;
    };
    canPlaceToken: boolean;
    onOpenChange?: (open: boolean) => void;
    onSelectTokenTemplate?: (templateId: string) => void;
    onTabChange: (tab: DraggablesSidebarTab) => void;
    open?: boolean;
    tokenLibrary: Omit<
      React.ComponentProps<typeof TokenContentLibary>,
      'canPlaceToken' | 'onSelectTemplate'
    >;
  }
) {
  const { t } = useLingui();
  const baseTabs: {
    label: string;
    value: DraggablesSidebarTab;
    icon: typeof Layers;
  }[] = [
    { label: t`Tiles`, value: 'tiles', icon: Layers },
    { label: t`Tokens`, value: 'tokens', icon: Users },
    { label: t`Background`, value: 'background', icon: Image },
  ];

  const {
    activeTab,
    playMode = false,
    background,
    canPlaceToken,
    onOpenChange,
    onSelectTokenTemplate,
    onTabChange,
    open,
    tokenLibrary,
    ...tileLibraryProps
  } = props;

  return (
    <EditorSidePanel
      docked={!playMode}
      onOpenChange={onOpenChange}
      open={open}
      side='right'
      storageKey='map_editor_right_panel_open'
      title={t`Library`}
      widthClassName='w-92'>
      <Tabs
        className='min-h-0 flex-1'
        onValueChange={(tab) => onTabChange(tab as DraggablesSidebarTab)}
        value={activeTab}>
        <TabsList className='w-full flex-wrap rounded-none *:min-w-max group-data-[orientation=horizontal]/tabs:h-auto'>
          {baseTabs
            .filter((tab) => !playMode || tab.value === 'tokens')
            .map((tab) => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                className={
                  playMode
                    ? 'h-11'
                    : 'h-14 flex-col gap-1 px-1 text-xs data-[state=active]:text-primary'
                }>
                {!playMode && <tab.icon aria-hidden />}
                {tab.label}
              </TabsTrigger>
            ))}
        </TabsList>
        {!playMode && (
          <>
            <TabsContent value='tiles' className='min-h-0 overflow-hidden'>
              <TileLibraryContent className='h-full' {...tileLibraryProps} />
            </TabsContent>
            <TabsContent value='background' className='min-h-0 overflow-hidden'>
              {background ? (
                <MapBackgroundPanel map={background.map} />
              ) : (
                t`No background available`
              )}
            </TabsContent>
          </>
        )}
        <TabsContent value='tokens' className='min-h-0 overflow-auto'>
          <TokenContentLibary
            canPlaceToken={canPlaceToken}
            onSelectTemplate={onSelectTokenTemplate}
            {...tokenLibrary}
          />
        </TabsContent>
      </Tabs>
    </EditorSidePanel>
  );
}
