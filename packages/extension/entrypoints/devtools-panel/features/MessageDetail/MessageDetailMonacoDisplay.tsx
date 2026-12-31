import { useEffect, useRef } from 'react';
import Editor from '@monaco-editor/react';
import type { monaco } from '../../monaco';

export type MessageDetailMonacoDisplayProps = {
  payload: string;
  theme: 'light' | 'dark';
};

const EDITOR_OPTIONS: monaco.editor.IStandaloneEditorConstructionOptions = {
  ariaLabel: 'Message Payload',
  readOnly: true,
  domReadOnly: true,
  minimap: { enabled: false },
  automaticLayout: true,
  fontSize: 12,
  wordWrap: 'on',
  wrappingIndent: 'same',
  scrollBeyondLastLine: false,
  overviewRulerLanes: 0,
};

export function MessageDetailMonacoDisplay({ payload, theme }: MessageDetailMonacoDisplayProps) {
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);

  useEffect(() => {
    editorRef.current?.setScrollPosition({ scrollTop: 0, scrollLeft: 0 });
  }, [payload]);

  return (
    <Editor
      theme={theme === 'dark' ? 'vs-dark' : 'light'}
      height="100%"
      width="100%"
      language="plaintext"
      loading={null}
      options={EDITOR_OPTIONS}
      onMount={(editor) => {
        editorRef.current = editor;
      }}
      value={payload}
    ></Editor>
  );
}
