/**
 * Based on shadcn/ui new-york-v4:
 * https://github.com/shadcn-ui/ui/blob/7869defd429cd8451407c8925e2dd0b55242d569/apps/v4/registry/new-york-v4/ui/textarea.tsx
 *
 * Changes: None (aside from relative import paths)
 */

import * as React from 'react';
import { cn } from '../lib/cn';

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:bg-input/30 flex field-sizing-content min-h-16 w-full rounded-md border bg-transparent px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
