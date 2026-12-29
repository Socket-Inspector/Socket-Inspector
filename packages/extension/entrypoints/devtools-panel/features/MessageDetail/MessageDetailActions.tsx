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
    <div>
      <SimpleTooltip content="Copy to Clipboard">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Copy to Clipboard"
          onClick={() => {
            onCopyToClipboardClicked();
          }}
        >
          <Copy className="size-5" />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content="Copy to Message Composer">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Copy to Message Composer"
          onClick={() => {
            onCopyToComposerClicked();
          }}
        >
          <ClipboardPaste className="size-5" />
        </Button>
      </SimpleTooltip>
    </div>
  );
}
