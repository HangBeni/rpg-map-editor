import { Trans, useLingui } from '@lingui/react/macro';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';

import { EditorSidePanel } from './editor-sidebar';
import { TileLibraryContent } from './tile-content';
import TokenContentLibary from './token-content-libary';

export function DraggablesSidebar(
  props: Omit<
    React.ComponentProps<typeof TileLibraryContent>,
    'className' | 'scrollAreaClassName'
  > & {
    templates: TokenTemplateWithAsset[];
  }
) {
  const { t } = useLingui();
  const { templates, ...tileLibraryProps } = props;

  return (
    <EditorSidePanel
      side='right'
      storageKey='map_editor_right_panel_open'
      title={t`Tile Library`}
      widthClassName='w-72'>
      <Tabs className='h-full' defaultValue='tiles'>
        <TabsList className='w-full overflow-x-scroll *:min-w-max'>
          <TabsTrigger value='tiles'>
            <Trans>Tiles</Trans>
          </TabsTrigger>
          <TabsTrigger value='tokens'>
            <Trans>Token</Trans>
          </TabsTrigger>
        </TabsList>
        <TabsContent value='tiles'>
          <TileLibraryContent
            className='h-full'
            scrollAreaClassName='h-[calc(100svh-144px)]'
            {...tileLibraryProps}
          />
        </TabsContent>
        <TabsContent value='tokens'>
          <TokenContentLibary templates={templates} />
        </TabsContent>
      </Tabs>
    </EditorSidePanel>
  );
}
