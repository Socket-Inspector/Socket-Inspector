import type { ReactNode } from 'react';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@socket-inspector/shadcn/ContextMenu';

export type SimpleContextMenuItem = {
  label: string;
  onSelect: () => void;
};

export type SimpleContextMenuProps = {
  items: ReadonlyArray<SimpleContextMenuItem>;
  children: ReactNode;
};

export function SimpleContextMenu({ items, children }: SimpleContextMenuProps): ReactNode {
  if (items.length === 0) {
    return children;
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent>
        {items.map((item) => (
          <ContextMenuItem key={item.label} onSelect={item.onSelect}>
            {item.label}
          </ContextMenuItem>
        ))}
      </ContextMenuContent>
    </ContextMenu>
  );
}
