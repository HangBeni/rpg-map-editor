import { Trans, useLingui } from '@lingui/react/macro';
import { type JSX, useState } from 'react';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';

import { EditorSidePanel } from './editor-sidebar';
import { TileLibraryContent } from './tile-content';
import TokenContentLibary from './token-content-libary';

type DraggablesSidebarTabs = 'tiles' | 'tokens';
const tabs = [
  {
    label: <Trans>Tiles</Trans>,
    value: 'tiles',
  },
  {
    label: <Trans>Tokens</Trans>,
    value: 'tokens',
  },
] as { label: JSX.Element; value: DraggablesSidebarTabs }[];

export function DraggablesSidebar(
  props: Omit<
    React.ComponentProps<typeof TileLibraryContent>,
    'className' | 'scrollAreaClassName'
  > & {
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
    canWrite,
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
      title={t`Tile Library`}
      widthClassName='w-72'>
      <Tabs
        className='h-full'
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
