import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarSeparator,
} from '@socket-inspector/shadcn/Sidebar';
import type { SocketDetails } from '@/domain/socket';
import { ExternalLinkFooter } from '@/components/ExternalLinkFooter';
import { SocketConnectionMenuItem } from './SocketConnectionMenuItem';

export type CloseSocketRequest = {
  socketId: SocketDetails['id'];
  code: number;
  reason?: string;
};

export type SocketSidebarProps = {
  sockets: Array<SocketDetails>;
  selectedSocketId?: SocketDetails['id'];
  onSelectSocket: (socketId: SocketDetails['id']) => void;
  onCloseSocket: (request: CloseSocketRequest) => void;
};

export function SocketSidebar({
  sockets,
  selectedSocketId,
  onSelectSocket,
  onCloseSocket,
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
                  onSelect={() => {
                    onSelectSocket(socket.id);
                  }}
                  onClose={(data) => {
                    onCloseSocket({ socketId: socket.id, ...data });
                  }}
                ></SocketConnectionMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarSeparator />
      <SidebarFooter className="flex-row justify-center">
        <ExternalLinkFooter></ExternalLinkFooter>
      </SidebarFooter>
    </Sidebar>
  );
}
