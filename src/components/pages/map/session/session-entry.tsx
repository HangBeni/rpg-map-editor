import type { ReactNode } from 'react';

export function SessionEntry({
  title,
  alert,
  children,
}: {
  title: string;
  alert?: boolean;
  children: ReactNode;
}) {
  return (
    <div className='session-entry grid min-h-svh place-items-center px-5 py-8'>
      <section className='pxl-panel w-full max-w-[30rem] min-w-0 overflow-hidden bg-popover text-popover-foreground'>
        <img
          src='/session-camp.png'
          width={264}
          height={96}
          alt=''
          className='w-full border-b-2 border-(--pxl-edge) [image-rendering:pixelated]'
        />
        <div
          role={alert ? 'alert' : undefined}
          className='grid gap-4 p-5 wrap-anywhere sm:p-8'>
          <h1 className='font-ornament text-2xl leading-tight font-bold sm:text-3xl'>
            {title}
          </h1>
          {children}
        </div>
      </section>
    </div>
  );
}
