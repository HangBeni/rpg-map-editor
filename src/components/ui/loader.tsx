import { useLingui } from '@lingui/react/macro';
import { Loader2 } from 'lucide-react';

export function Loader() {
  const { t } = useLingui();
  return (
    <div className='flex min-h-96 flex-col items-center justify-center gap-2'>
      <Loader2 className='animate-spin' />
      <p className='text-center font-bold text-lg'>{t`Loading...`}</p>
    </div>
  );
}
