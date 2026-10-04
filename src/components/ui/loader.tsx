import { useLingui } from '@lingui/react/macro';
import { Loader2Icon } from 'lucide-react';

export function Loader() {
  const { t } = useLingui();
  return (
    <div className='flex min-h-96 flex-col items-center justify-center gap-2'>
      <Loader2Icon className='animate-spin' />
      <p className='text-center text-lg font-bold'>{t`Loading...`}</p>
    </div>
  );
}
