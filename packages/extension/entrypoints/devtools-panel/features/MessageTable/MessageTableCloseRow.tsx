import { Ban } from 'lucide-react';
import { TableCell, TableRow } from '@socket-inspector/shadcn/Table';

export type MessageTableCloseRowProps = {
  text: string;
  time: string;
  ariaRowIndex: number;
};

export function MessageTableCloseRow({ text, time, ariaRowIndex }: MessageTableCloseRowProps) {
  return (
    <TableRow
      className="text-muted-foreground hover:bg-transparent"
      role="row"
      aria-rowindex={ariaRowIndex}
      data-testid="message-table-close-row"
    >
      <TableCell
        role="gridcell"
        aria-colindex={1}
        className="flex items-center space-x-2 px-2 py-1 text-xs"
      >
        <Ban aria-hidden className="h-4 w-4 flex-none shrink-0 text-red-400"></Ban>
        <span className="min-w-0 flex-1 truncate">{text}</span>
      </TableCell>
      <TableCell role="gridcell" aria-colindex={2} className="px-2 py-1 text-xs tabular-nums">
        {time}
      </TableCell>
    </TableRow>
  );
}
