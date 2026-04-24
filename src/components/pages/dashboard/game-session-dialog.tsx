import { Trans } from '@lingui/react/macro';
import { Swords } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

export default function GameSessionDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          aria-label='Play'
          className='rounded-full'
          type='button'
          variant='ghost'
          size='icon'>
          <Swords className='size-4' />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            <Trans>Set new session</Trans>
          </DialogTitle>
        </DialogHeader>
        {/*TODO: Form fields*/}
      </DialogContent>
    </Dialog>
  );
}
