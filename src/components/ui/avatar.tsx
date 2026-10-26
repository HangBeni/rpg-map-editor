import { useState } from 'react';

import { cn } from '@/utils';
import { getNameInitial } from '@/utils/name';

interface AvatarProps {
  src?: string | null;
  name?: string | null;
  className?: string;
}

export function Avatar({ src, name, className }: AvatarProps) {
  const [errored, setErrored] = useState(false);
  if (src && !errored) {
    return (
      <img
        src={src}
        alt={name ?? ''}
        onError={() => setErrored(true)}
        className={cn('rounded-full object-cover', className)}
      />
    );
  }
  return (
    <div
      aria-hidden
      className={cn(
        'flex items-center justify-center rounded-full bg-muted font-semibold',
        className
      )}>
      {getNameInitial(name)}
    </div>
  );
}
