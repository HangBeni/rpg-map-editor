import { Link } from '@tanstack/react-router';
import { Swords } from 'lucide-react';

import { LanguageSwitcher } from '@/components/language-switcher';
import SignOutButton from '@/components/sign-out-button';
import { ThemeSwitcher } from '@/components/theme-switcher';

export function Navbar() {
  return (
    <header className='sticky top-0 z-50 flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background px-4'>
      <div className='flex items-center gap-2'>
        <div className='flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground'>
          <Swords className='size-4' />
        </div>
        <Link to='/' className='text-base font-semibold tracking-tight'>
          Realm Forge
        </Link>
      </div>
      <div className='flex items-center gap-1'>
        <LanguageSwitcher />
        <ThemeSwitcher />
        <SignOutButton />
      </div>
    </header>
  );
}
