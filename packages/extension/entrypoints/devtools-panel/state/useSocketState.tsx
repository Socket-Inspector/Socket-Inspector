import type { ServiceWorkerConnector } from '@/utils/serviceWorkerMessaging';
import type { Packet } from '@/utils/sharedTypes/sharedTypes';
import { createInitialState, reducer } from './reducer';
import type { SocketState, ReducerAction } from './stateTypes';
import { createContext, type ReactNode, useContext, useEffect, useReducer } from 'react';

export type SocketContext = {
  socketState: SocketState;
  dispatch: React.Dispatch<ReducerAction>;
  sendPacket: (packet: Packet) => void;
};

const SocketStateContext = createContext<SocketContext | null>(null);

export function SocketStateProvider(props: {
  serviceWorkerConnector: ServiceWorkerConnector;
  children: ReactNode;
}) {
  const [state, dispatch] = useReducer(reducer, createInitialState());

  const sendPacket = (packet: Packet) => {
    props.serviceWorkerConnector.sendPacket(packet);
  };

  useEffect(() => {
    props.serviceWorkerConnector.subscribe((packet: Packet) => {
      dispatch(packet);
    });
  }, [props.serviceWorkerConnector]);

  return (
    <SocketStateContext value={{ socketState: state, dispatch, sendPacket }}>
      {props.children}
    </SocketStateContext>
  );
}

export function useSocketState(): SocketContext {
  const context = useContext(SocketStateContext);
  if (context === null) {
    throw new Error('useSocketState must be used within a SocketStateProvider');
  }
  return context;
}
