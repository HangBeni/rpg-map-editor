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
            'size-8 text-muted-foreground hover:text-accent-foreground',
            variant === 'default' && 'bg-transparent hover:bg-accent',
            variant === 'ghost' && 'bg-transparent hover:bg-accent',
            active &&
              'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground'
          )}
          aria-pressed={active}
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
