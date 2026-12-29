import type { ComponentProps, ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@socket-inspector/shadcn/Tooltip';

const TOOLTIP_DELAY_DURATION_MS = 500;

type TooltipPositionProps = Pick<
  ComponentProps<typeof TooltipContent>,
  'side' | 'align' | 'sideOffset' | 'collisionPadding'
>;

export type SimpleTooltipProps = TooltipPositionProps & {
  content: ReactNode;
  children: ReactNode;
};

export function SimpleTooltip({
  content,
  children,
  ...contentProps
}: SimpleTooltipProps): ReactNode {
  return (
    <Tooltip delayDuration={TOOLTIP_DELAY_DURATION_MS}>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent {...contentProps}>{content}</TooltipContent>
    </Tooltip>
  );
}
