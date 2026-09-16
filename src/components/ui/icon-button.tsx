import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/utils';

export function IconButton({
  active,
  children,
  disabled,
  label,
  onClick,
  variant = 'default',
}: {
  active?: boolean;
  children: React.ReactNode;
  disabled?: boolean;
  label: string;
  onClick?: () => void;
  variant?: 'default' | 'ghost';
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          aria-label={label}
          className={cn(
            'size-8 text-zinc-400 hover:text-zinc-100',
            variant === 'default' && 'bg-transparent hover:bg-zinc-800',
            variant === 'ghost' && 'bg-transparent hover:bg-zinc-800',
            active && 'bg-emerald-600 text-emerald-950 hover:bg-emerald-500'
          )}
          disabled={disabled}
          onClick={onClick}
          size='icon'
          variant='ghost'>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
