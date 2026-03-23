import { Trans } from '@lingui/react/macro';
import { MapPlus, Swords } from 'lucide-react';

import { Button } from '../ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';

export default function UserHeadbar() {
  return (
    <div className='flex w-full justify-end'>
      <div className='flex items-center gap-2 rounded-full border border-border/70 bg-background/80 p-1'>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              aria-label='Play'
              className='rounded-full'
              type='button'
              variant='ghost'
              size='icon'>
              <Swords className='size-4' />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>
              <Trans>Play</Trans>
            </p>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              aria-label='Create new map'
              className='rounded-full'
              type='button'
              variant='ghost'
              size='icon'>
              <MapPlus className='size-4' />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>
              <Trans>Create new map</Trans>
            </p>
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
