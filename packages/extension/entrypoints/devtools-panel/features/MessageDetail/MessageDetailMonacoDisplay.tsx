import { useEffect, useRef } from 'react';
import Editor from '@monaco-editor/react';
import type { monaco } from '../../monaco';

export type MessageDetailMonacoDisplayProps = {
  payload: string;
  language: 'plaintext' | 'json';
  theme: 'light' | 'dark';
};

const EDITOR_OPTIONS: monaco.editor.IStandaloneEditorConstructionOptions = {
  ariaLabel: 'Message Payload',
  minimap: { enabled: false },
  automaticLayout: true,
  fontSize: 12,
  wordWrap: 'on',
  wrappingIndent: 'same',
  overviewRulerLanes: 0,
  readOnly: true,
  domReadOnly: true,
  lineNumbersMinChars: 3,
  lineNumbers: 'off',
  padding: { top: 6, bottom: 6 },
  renderLineHighlight: 'none',
  occurrencesHighlight: 'off',
  scrollBeyondLastLine: false,
};

export function MessageDetailMonacoDisplay({
  payload,
  language,
  theme,
}: MessageDetailMonacoDisplayProps) {
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);

  useEffect(() => {
    editorRef.current?.setScrollPosition({ scrollTop: 0, scrollLeft: 0 });
  }, [payload, language]);

  return (
    <Editor
      theme={theme === 'dark' ? 'vs-dark' : 'light'}
      height="100%"
      width="100%"
      language={language}
      loading={null}
      options={EDITOR_OPTIONS}
      onMount={(editor) => {
        editorRef.current = editor;
      }}
      value={payload}
    ></Editor>
  );
}
