import { Button } from '@socket-inspector/shadcn/Button';
import { BookOpen, CircleHelp, Heart } from 'lucide-react';
import { SimpleTooltip } from './SimpleTooltip';

export function ExternalLinkFooter() {
  return (
    <div className="flex items-center justify-center gap-1">
      <SimpleTooltip content="Docs">
        <Button asChild variant="ghost" size="icon" className="h-8 w-8">
          <a
            href="https://socketinspector.com/docs/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View documentation"
          >
            <BookOpen className="h-4 w-4" />
          </a>
        </Button>
      </SimpleTooltip>

      <SimpleTooltip content="Support">
        <Button asChild variant="ghost" size="icon" className="h-8 w-8">
          <a
            href="https://github.com/Socket-Inspector/Socket-Inspector#support"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Get support or report issues"
          >
            <CircleHelp className="h-4 w-4" />
          </a>
        </Button>
      </SimpleTooltip>

      <SimpleTooltip content="Rate Extension">
        <Button asChild variant="ghost" size="icon" className="h-8 w-8">
          <a
            href="https://chromewebstore.google.com/detail/socket-inspector/kecipkncnnofappfmapgmfailmnbaoaf/reviews"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Rate this extension"
          >
            <Heart className="h-4 w-4" />
          </a>
        </Button>
      </SimpleTooltip>
    </div>
  );
}
