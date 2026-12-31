/**
 * Based on shadcn/ui new-york-v4:
 * https://github.com/shadcn-ui/ui/blob/7869defd429cd8451407c8925e2dd0b55242d569/apps/v4/registry/new-york-v4/ui/skeleton.tsx
 *
 * Changes: None (aside from relative import paths)
 */

import { cn } from '../lib/cn';

function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      className={cn('bg-accent animate-pulse rounded-md', className)}
      {...props}
    />
  );
}

export { Skeleton };
