import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
} from '@socket-inspector/shadcn/Sidebar';
import type { SocketDetails } from '@/utils/sharedTypes/sharedTypes';
import type { SendPacket, SocketDispatch } from '../../state/stateTypes';
import { SocketStatusIcon } from './SocketStatusIcon';
import { X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@socket-inspector/shadcn/Popover';
import { useId, useState } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@socket-inspector/shadcn/Tooltip';
import { CloseSocketForm } from '../CloseSocketForm/CloseSocketForm';
import { ExternalLinkFooter } from '@/components/ExternalLinkFooter';

export type SocketSidebarProps = {
  sockets: Array<SocketDetails>;
  selectedSocketId?: SocketDetails['id'];
  dispatch: SocketDispatch;
  sendPacket: SendPacket;
};

export function SocketSidebar({
  sockets,
  selectedSocketId,
  dispatch,
  sendPacket,
}: SocketSidebarProps) {
  return (
    <Sidebar collapsible="none">
      <SidebarContent role="navigation" aria-labelledby="ws-heading">
        <SidebarGroup>
          <SidebarGroupLabel>
            <h2 id="ws-heading">WebSocket Connections</h2>
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {sockets.map((socket) => (
                <SocketConnectionMenuItem
                  key={socket.id}
                  socket={socket}
                  isSelected={socket.id === selectedSocketId}
                  sendPacket={sendPacket}
                  onSelect={() => {
                    dispatch({
                      type: 'SELECT_SOCKET',
                      payload: { selectedSocketId: socket.id },
                    });
                  }}
                ></SocketConnectionMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarSeparator />
      <SocketSidebarFooter />
    </Sidebar>
  );
}

function SocketSidebarFooter() {
  return (
    <SidebarFooter className="flex-row justify-center">
      <ExternalLinkFooter></ExternalLinkFooter>
    </SidebarFooter>
  );
}

type SocketConnectionMenuItemProps = {
  socket: SocketDetails;
  onSelect: () => any;
  isSelected: boolean;
  sendPacket: SendPacket;
};

function SocketConnectionMenuItem({
  socket,
  isSelected,
  onSelect,
  sendPacket,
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
        <Tooltip delayDuration={500}>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <SidebarMenuAction className="hover:bg-primary/13 dark:hover:bg-primary/20 data-[state=open]:bg-primary/10 dark:data-[state=open]:bg-primary/13">
                <X className="h-4 w-4"></X>
                <span className="sr-only">Close connection to {socket.url}</span>
              </SidebarMenuAction>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent>Close Connection</TooltipContent>
        </Tooltip>
        <PopoverContent
          side="right"
          align="start"
          className="w-72"
          aria-labelledby={closeFormHeadingId}
        >
          <CloseSocketForm
            socketId={socket.id}
            socketStatus={socket.status}
            headingId={closeFormHeadingId}
            sendPacket={sendPacket}
            onSubmit={() => {
              setIsPopoverOpen(false);
            }}
          ></CloseSocketForm>
        </PopoverContent>
      </Popover>
    </SidebarMenuItem>
  );
}
