import { createContext, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@socket-inspector/shadcn/Resizable';
import { useBreakpoint } from './useBreakpoint';

type ThreePaneSlots = {
  topContainer: HTMLDivElement | null;
  middleContainer: HTMLDivElement | null;
  rightOrBottomContainer: HTMLDivElement | null;
};

const ThreePaneContext = createContext<ThreePaneSlots | null>(null);

export type AppLayoutProps = {
  leftSidebar: ReactNode;
  children: ReactNode;
};

export function AppLayout({ leftSidebar, children }: AppLayoutProps): ReactNode {
  return (
    <div className="h-screen w-screen">
      <ResizablePanelGroup direction="horizontal">
        <ResizablePanel id="left-sidebar-panel" order={1} defaultSize={20} minSize={2}>
          {leftSidebar}
        </ResizablePanel>
        <ResizableHandle />
        {children}
      </ResizablePanelGroup>
    </div>
  );
}

export type SinglePaneLayoutProps = {
  children: ReactNode;
};

export function SinglePaneLayout({ children }: SinglePaneLayoutProps): ReactNode {
  return (
    <ResizablePanel id="content-panel" order={2} defaultSize={80} minSize={2}>
      {children}
    </ResizablePanel>
  );
}

export type ThreePaneLayoutProps = {
  children: ReactNode;
};

export function ThreePaneLayout({ children }: ThreePaneLayoutProps): ReactNode {
  const breakpoint = useBreakpoint();
  const isWideViewport = ['lg', 'xl', '2xl'].includes(breakpoint);

  const [topContainer, setTopContainer] = useState<HTMLDivElement | null>(null);
  const [middleContainer, setMiddleContainer] = useState<HTMLDivElement | null>(null);
  const [rightOrBottomContainer, setRightOrBottomContainer] = useState<HTMLDivElement | null>(null);

  return (
    <ThreePaneContext value={{ topContainer, middleContainer, rightOrBottomContainer }}>
      <ResizablePanel
        id="content-panel"
        order={2}
        defaultSize={isWideViewport ? 50 : 80}
        minSize={2}
      >
        <ResizablePanelGroup direction="vertical">
          <ResizablePanel
            id="top-panel"
            order={1}
            defaultSize={isWideViewport ? 70 : 43}
            minSize={2}
          >
            <div ref={setTopContainer} className="h-full w-full" />
          </ResizablePanel>
          <ResizableHandle />
          <ResizablePanel
            id="middle-panel"
            order={2}
            defaultSize={isWideViewport ? 30 : 14}
            minSize={2}
          >
            <div ref={setMiddleContainer} className="h-full w-full" />
          </ResizablePanel>
          {!isWideViewport && (
            <>
              <ResizableHandle />
              <ResizablePanel id="bottom-panel" order={3} defaultSize={43} minSize={2}>
                <div ref={setRightOrBottomContainer} className="h-full w-full" />
              </ResizablePanel>
            </>
          )}
        </ResizablePanelGroup>
      </ResizablePanel>
      {isWideViewport && (
        <>
          <ResizableHandle />
          <ResizablePanel id="right-panel" order={3} defaultSize={30} minSize={2}>
            <div ref={setRightOrBottomContainer} className="h-full w-full" />
          </ResizablePanel>
        </>
      )}
      {children}
    </ThreePaneContext>
  );
}

export type PaneProps = {
  children: ReactNode;
};

export function TopPane({ children }: PaneProps): ReactNode {
  const { topContainer } = useThreePaneSlots('TopPane');
  return topContainer ? createPortal(children, topContainer) : null;
}

export function MiddlePane({ children }: PaneProps): ReactNode {
  const { middleContainer } = useThreePaneSlots('MiddlePane');
  return middleContainer ? createPortal(children, middleContainer) : null;
}

export function RightOrBottomPane({ children }: PaneProps): ReactNode {
  const { rightOrBottomContainer } = useThreePaneSlots('RightOrBottomPane');
  return rightOrBottomContainer ? createPortal(children, rightOrBottomContainer) : null;
}

function useThreePaneSlots(componentName: string): ThreePaneSlots {
  const slots = useContext(ThreePaneContext);
  if (!slots) {
    throw new Error(`${componentName} must be rendered within a ThreePaneLayout`);
  }
  return slots;
}
