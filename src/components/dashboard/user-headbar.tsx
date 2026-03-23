import { useLingui } from '@lingui/react/macro';
import { MapPlus, Swords } from 'lucide-react';

import { Button } from '../ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';

export default function UserHeadbar() {
  const { t } = useLingui();
  return (
    <div className='flex w-full justify-between'>
      <h1>{t`Map editor`}</h1>
      <div className='flex gap-2'>
        <Tooltip>
          <TooltipTrigger>
            <Button type='button' variant='ghost' size='icon'>
              <Swords />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>{t`Play`}</p>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger>
            <Button type='button' variant='ghost' size='icon'>
              <MapPlus />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>{t`Create new map`}</p>
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
