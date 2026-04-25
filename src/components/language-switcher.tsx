import { Trans, useLingui } from '@lingui/react/macro';
import { useNavigate } from '@tanstack/react-router';
import { Languages } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/utils';
import { changeLanguage } from '@/utils/lingui/update-language';

export function LanguageSwitcher() {
  const navigate = useNavigate();
  const { i18n } = useLingui();

  const switchLanguage = async (lang: string) => {
    await changeLanguage(lang);
    await navigate({ to: '.' });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant='ghost' size='icon' className='size-9'>
          <Languages className='size-4' />
          <span className='sr-only'>
            <Trans>Language</Trans>
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end'>
        <DropdownMenuItem
          onClick={() => switchLanguage('hu')}
          className={cn(i18n.locale === 'hu' && 'bg-accent')}>
          Magyar
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => switchLanguage('en')}
          className={cn(i18n.locale === 'en' && 'bg-accent')}>
          English
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
