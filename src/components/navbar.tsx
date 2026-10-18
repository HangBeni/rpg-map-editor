import { Link } from '@tanstack/react-router';
import { Swords } from 'lucide-react';

import { LanguageSwitcher } from '@/components/language-switcher';
import SignOutButton from '@/components/sign-out-button';
import { ThemeSwitcher } from '@/components/theme-switcher';

export function Navbar() {
  return (
    <header className='pxl-masthead sticky top-0 z-50 flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background px-2 sm:px-4'>
      <div className='flex min-w-0 items-center gap-2'>
        <div className='pxl-crest hidden size-8 shrink-0 items-center justify-center rounded-md sm:flex'>
          <Swords className='size-4' />
        </div>
        <Link to='/' className='pxl-brand truncate'>
          Realm Forge
        </Link>
      </div>
      <div className='flex shrink-0 items-center gap-1'>
        <LanguageSwitcher />
        <ThemeSwitcher />
        <SignOutButton />
      </div>
    </header>
  );
}
