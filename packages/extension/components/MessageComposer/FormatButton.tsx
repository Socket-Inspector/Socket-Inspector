import { Braces } from 'lucide-react';
import { cn } from '@socket-inspector/shadcn';
import { Button } from '@socket-inspector/shadcn/Button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@socket-inspector/shadcn/Tooltip';

export type FormatButtonProps = {
  formatButtonRef: React.RefObject<HTMLButtonElement | null>;
  disabled: boolean;
  tooltipText: string;
  onClick: () => void;
};

export function FormatButton({
  formatButtonRef,
  disabled,
  tooltipText,
  onClick,
}: FormatButtonProps) {
  return (
    <TooltipProvider>
      <Tooltip delayDuration={500}>
        <TooltipTrigger asChild>
          <Button
            className={cn(
              'absolute -top-10 right-0 z-10 cursor-pointer',
              disabled && 'cursor-not-allowed opacity-50',
            )}
            ref={formatButtonRef}
            type="button"
            aria-label="Format payload"
            aria-disabled={disabled}
            tabIndex={disabled ? -1 : 0}
            variant="ghost"
            size="icon"
            onClick={() => {
              if (disabled) {
                return;
              }
              onClick();
            }}
          >
            <Braces className="size-4"></Braces>
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top" align="start" collisionPadding={{ right: 5 }}>
          {tooltipText}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
