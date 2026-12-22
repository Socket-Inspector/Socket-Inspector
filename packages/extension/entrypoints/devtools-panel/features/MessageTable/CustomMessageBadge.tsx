import { Badge } from '@socket-inspector/shadcn/Badge';

export function CustomMessageBadge() {
  return (
    <Badge
      variant="outline"
      className="h-[15px] border-orange-500 bg-orange-50 text-orange-700 dark:border-orange-600 dark:bg-orange-950 dark:text-orange-300"
    >
      Custom
    </Badge>
  );
}
