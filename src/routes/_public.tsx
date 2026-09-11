import { createFileRoute, Outlet } from '@tanstack/react-router';

import { LanguageSwitcher } from '@/components/language-switcher';
import { ThemeSwitcher } from '@/components/theme-switcher';

export const Route = createFileRoute('/_public')({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <div className='flex flex-col gap-2 p-2'>
      <div className='flex gap-2'>
        <LanguageSwitcher />
        <ThemeSwitcher />
      </div>
      <Outlet />
    </div>
  );
}
