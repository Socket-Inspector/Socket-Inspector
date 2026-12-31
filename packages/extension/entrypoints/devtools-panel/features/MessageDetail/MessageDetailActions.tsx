import { SimpleTooltip } from '@/components/SimpleTooltip';
import { Copy, ClipboardPaste } from 'lucide-react';
import { Button } from '@socket-inspector/shadcn/Button';

export type MessageDetailActionsProps = {
  onCopyToClipboardClicked: () => void;
  onCopyToComposerClicked: () => void;
};

export function MessageDetailActions({
  onCopyToClipboardClicked,
  onCopyToComposerClicked,
}: MessageDetailActionsProps) {
  return (
    <div className="flex items-center gap-1">
      <SimpleTooltip content="Copy to Clipboard">
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground h-6 w-6"
          aria-label="Copy to Clipboard"
          onClick={() => {
            onCopyToClipboardClicked();
          }}
        >
          <Copy className="h-4 w-4" />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content="Copy to Message Composer">
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground h-6 w-6"
          aria-label="Copy to Message Composer"
          onClick={() => {
            onCopyToComposerClicked();
          }}
        >
          <ClipboardPaste className="h-4 w-4" />
        </Button>
      </SimpleTooltip>
    </div>
  );
}
