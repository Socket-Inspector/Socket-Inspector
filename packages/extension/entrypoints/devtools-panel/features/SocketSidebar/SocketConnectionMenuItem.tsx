import {
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@socket-inspector/shadcn/Sidebar';
import type { SocketDetails } from '@/domain/socket';
import { SocketStatusIcon } from './SocketStatusIcon';
import { X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@socket-inspector/shadcn/Popover';
import { useId, useState } from 'react';
import { SimpleTooltip } from '@/components/SimpleTooltip';
import {
  CloseSocketForm,
  type CloseSocketFormSubmitData,
} from '../CloseSocketForm/CloseSocketForm';

export type SocketConnectionMenuItemProps = {
  socket: SocketDetails;
  isSelected: boolean;
  onSelect: () => void;
  onClose: (data: CloseSocketFormSubmitData) => void;
};

export function SocketConnectionMenuItem({
  socket,
  isSelected,
  onSelect,
  onClose,
}: SocketConnectionMenuItemProps) {
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const closeFormHeadingId = useId();
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        isActive={isSelected}
        onClick={() => {
          onSelect();
        }}
      >
        <SocketStatusIcon socketStatus={socket.status}></SocketStatusIcon>
        <span>{socket.url}</span>
      </SidebarMenuButton>
      <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
        <SimpleTooltip content="Close Connection">
          <PopoverTrigger asChild>
            <SidebarMenuAction className="hover:bg-primary/13 dark:hover:bg-primary/20 data-[state=open]:bg-primary/10 dark:data-[state=open]:bg-primary/13">
              <X className="h-4 w-4"></X>
              <span className="sr-only">Close connection to {socket.url}</span>
            </SidebarMenuAction>
          </PopoverTrigger>
        </SimpleTooltip>
        <PopoverContent
          side="right"
          align="start"
          className="w-72"
          aria-labelledby={closeFormHeadingId}
        >
          <CloseSocketForm
            socketStatus={socket.status}
            headingId={closeFormHeadingId}
            onSubmit={(data) => {
              onClose(data);
              setIsPopoverOpen(false);
            }}
          ></CloseSocketForm>
        </PopoverContent>
      </Popover>
    </SidebarMenuItem>
  );
}
