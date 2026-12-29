import type { ReactNode } from 'react';
import type { SocketDetails } from '@/domain/socket';
import { SimpleTooltip } from '@/components/SimpleTooltip';
import { Ban, Circle, Loader2 } from 'lucide-react';

export type SocketStatusIconProps = {
  socketStatus: SocketDetails['status'];
};

export function SocketStatusIcon({ socketStatus }: SocketStatusIconProps) {
  let tooltipText: string;
  let icon: ReactNode;

  if (socketStatus === 'CONNECTING') {
    tooltipText = 'Connecting';
    icon = <Loader2 className="animate-spin" aria-label="Connecting" strokeWidth={2}></Loader2>;
  } else if (socketStatus === 'OPEN') {
    tooltipText = 'Connected';
    icon = (
      <Circle
        className="text-green-500"
        fill="currentColor"
        aria-label="Connected"
        strokeWidth={2}
      ></Circle>
    );
  } else if (socketStatus === 'CLOSED') {
    tooltipText = 'Disconnected';
    icon = <Ban className="text-red-400" aria-label="Disconnected" strokeWidth={2}></Ban>;
  } else {
    return null;
  }

  return (
    <SimpleTooltip content={tooltipText} side="top" sideOffset={4} collisionPadding={{ left: 5 }}>
      {icon}
    </SimpleTooltip>
  );
}
