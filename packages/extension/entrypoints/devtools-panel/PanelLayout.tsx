import type { ReactNode } from 'react';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@socket-inspector/shadcn/Resizable';
import { useBreakpoint } from '@/hooks/useBreakpoint';

export type ThreePaneContent = {
  layout: 'three-pane';
  top: ReactNode;
  middle: ReactNode;
  rightOrBottom: ReactNode;
};

export type SinglePaneContent = {
  layout: 'single-pane';
  pane: ReactNode;
};

export type PanelLayoutContent = ThreePaneContent | SinglePaneContent;

export type PanelLayoutProps = {
  leftSidebar: ReactNode;
  content: PanelLayoutContent;
};

type ThreePanePanelsProps = {
  content: ThreePaneContent;
  isWideViewport: boolean;
};

function ThreePanePanels({ content, isWideViewport }: ThreePanePanelsProps): ReactNode {
  return (
    <>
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
            {content.top}
          </ResizablePanel>
          <ResizableHandle />
          <ResizablePanel
            id="middle-panel"
            order={2}
            defaultSize={isWideViewport ? 30 : 14}
            minSize={2}
          >
            {content.middle}
          </ResizablePanel>
          {!isWideViewport && (
            <>
              <ResizableHandle />
              <ResizablePanel id="bottom-panel" order={3} defaultSize={43} minSize={2}>
                {content.rightOrBottom}
              </ResizablePanel>
            </>
          )}
        </ResizablePanelGroup>
      </ResizablePanel>
      {isWideViewport && (
        <>
          <ResizableHandle />
          <ResizablePanel id="right-panel" order={3} defaultSize={30} minSize={2}>
            {content.rightOrBottom}
          </ResizablePanel>
        </>
      )}
    </>
  );
}

export function PanelLayout({ leftSidebar, content }: PanelLayoutProps): ReactNode {
  const breakpoint = useBreakpoint();
  const isWideViewport = ['lg', 'xl', '2xl'].includes(breakpoint);

  return (
    <div className="h-screen w-screen">
      <ResizablePanelGroup direction="horizontal">
        <ResizablePanel id="left-sidebar-panel" order={1} defaultSize={20} minSize={2}>
          {leftSidebar}
        </ResizablePanel>
        <ResizableHandle />
        {content.layout === 'three-pane' ? (
          <ThreePanePanels content={content} isWideViewport={isWideViewport} />
        ) : (
          <ResizablePanel id="content-panel" order={2} defaultSize={80} minSize={2}>
            {content.pane}
          </ResizablePanel>
        )}
      </ResizablePanelGroup>
    </div>
  );
}
