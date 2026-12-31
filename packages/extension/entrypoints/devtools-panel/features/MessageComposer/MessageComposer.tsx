import { useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import Editor from '@monaco-editor/react';
import { processJsonPayload, processTextPayload } from './payloadProcessors';
import type { SocketDetails, UserInjectedSocketMessage } from '@/domain/socket';
import type { monaco } from '../../monaco';
import { RadioGroup, RadioGroupItem } from '@socket-inspector/shadcn/RadioGroup';
import { Button } from '@socket-inspector/shadcn/Button';
import { Label } from '@socket-inspector/shadcn/Label';
import { FormatButton } from './FormatButton';

export type MessageComposerValue = {
  destination: UserInjectedSocketMessage['destination'];
  payload: string;
};

export type MessageComposerHandle = {
  setValue: (value: MessageComposerValue) => void;
  clearError: () => void;
};

export type MessageComposerSubmitData = {
  destination: UserInjectedSocketMessage['destination'];
  payload: string;
};

export type MessageComposerProps = {
  ref?: Ref<MessageComposerHandle>;
  theme: 'light' | 'dark';
  socketStatus: SocketDetails['status'];
  onSubmit: (message: MessageComposerSubmitData) => void;
};

type MessageComposerFormData = {
  destination: UserInjectedSocketMessage['destination'];
  payloadType: 'raw' | 'json';
  payload: string;
};

const EDITOR_OPTIONS: monaco.editor.IStandaloneEditorConstructionOptions = {
  ariaLabel: 'Payload Editor',
  minimap: { enabled: false },
  automaticLayout: true,
  fontSize: 12,
  wordWrap: 'on',
  wrappingIndent: 'same',
  overviewRulerLanes: 0,
  lineNumbers: 'off',
  occurrencesHighlight: 'off',
  scrollBeyondLastLine: false,
  ariaRequired: true,
  tabSize: 2,
  renderLineHighlightOnlyWhenFocus: true,
};

export function MessageComposer({ ref, theme, socketStatus, onSubmit }: MessageComposerProps) {
  const [formValues, setFormValues] = useState<MessageComposerFormData>({
    destination: 'client',
    payloadType: 'json',
    payload: '',
  });
  const [formError, setFormError] = useState<string | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      setValue: ({ destination, payload }) => {
        const validJSON = processJsonPayload(payload).success;
        setFormValues({
          destination,
          payloadType: validJSON ? 'json' : 'raw',
          payload,
        });
        setFormError(null);
      },
      clearError: () => {
        setFormError(null);
      },
    }),
    [],
  );

  const isFormatButtonDisabled = formValues.payloadType === 'raw';
  // using a ref here to avoid closure issues in the <Editor> onMount fn
  const isFormatButtonDisabledRef = useRef(isFormatButtonDisabled);
  useLayoutEffect(() => {
    isFormatButtonDisabledRef.current = isFormatButtonDisabled;
  }, [isFormatButtonDisabled]);

  const payloadTypeRadioGroup = useRef<HTMLDivElement>(null);
  const formatButton = useRef<HTMLButtonElement>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const submitButton = useRef<HTMLButtonElement>(null);

  const handleSubmit = () => {
    if (socketStatus === 'CONNECTING') {
      setFormError('Wait for server to connect before sending message');
      return;
    } else if (socketStatus === 'CLOSED') {
      setFormError('Cannot send a message on a closed socket');
      return;
    }

    const { destination, payloadType, payload } = formValues;

    const processingResult =
      payloadType === 'json' ? processJsonPayload(payload) : processTextPayload(payload);

    if (!processingResult.success) {
      setFormError(processingResult.error);
      return;
    }

    onSubmit({
      destination,
      payload: processingResult.data,
    });

    setFormError(null);
  };

  return (
    <form
      className="@container flex h-full min-h-0 w-full flex-col p-3"
      aria-labelledby="composer-heading"
      onSubmit={(e) => {
        e.preventDefault();
        handleSubmit();
      }}
    >
      <h2 id="composer-heading" className="mb-4 text-base font-semibold">
        Compose Custom Message
      </h2>

      <div className="mb-5 grid grid-cols-1 gap-4 @sm:grid-cols-2">
        <div className="grid gap-2">
          <Label asChild>
            <h3 id="destination-heading">Destination</h3>
          </Label>
          <RadioGroup
            className="flex flex-row"
            aria-labelledby="destination-heading"
            orientation="horizontal"
            value={formValues.destination}
            onValueChange={(value) => {
              setFormValues((s) => ({
                ...s,
                destination: value as 'client' | 'server',
              }));
            }}
          >
            <div className="flex items-center gap-3">
              <RadioGroupItem id="radio-destination-client" value="client" />
              <Label htmlFor="radio-destination-client">Client</Label>
            </div>

            <div className="flex items-center gap-3">
              <RadioGroupItem id="radio-destination-server" value="server" />
              <Label htmlFor="radio-destination-server">Server</Label>
            </div>
          </RadioGroup>
        </div>

        <div className="grid gap-2">
          <Label asChild>
            <h3 id="payload-type-heading">Payload Type</h3>
          </Label>
          <RadioGroup
            className="flex flex-row"
            aria-labelledby="payload-type-heading"
            orientation="horizontal"
            ref={payloadTypeRadioGroup}
            value={formValues.payloadType}
            onValueChange={(value) => {
              setFormValues((s) => ({
                ...s,
                payloadType: value as 'json' | 'raw',
              }));
              setFormError(null);
            }}
          >
            <div className="flex items-center gap-3">
              <RadioGroupItem value="json" id="radio-payload-json" />
              <Label htmlFor="radio-payload-json">JSON</Label>
            </div>

            <div className="flex items-center gap-3">
              <RadioGroupItem value="raw" id="radio-payload-raw" />
              <Label htmlFor="radio-payload-raw">Text</Label>
            </div>
          </RadioGroup>
        </div>
      </div>

      <div
        className="border-input dark:bg-input/30 relative max-h-70 min-h-0 w-full min-w-0 flex-1 rounded-md border bg-transparent px-1 py-1 shadow-xs outline-none"
        tabIndex={-1}
      >
        <FormatButton
          formatButtonRef={formatButton}
          disabled={isFormatButtonDisabled}
          tooltipText={isFormatButtonDisabled ? 'Cannot format raw text' : 'Format JSON'}
          onClick={() => {
            void editorRef.current?.getAction('editor.action.formatDocument')?.run();
          }}
        ></FormatButton>
        <Editor
          theme={theme === 'dark' ? 'vs-dark' : 'light'}
          height="100%"
          width="100%"
          language={formValues.payloadType === 'json' ? 'json' : 'plaintext'}
          loading={null}
          options={EDITOR_OPTIONS}
          onMount={(editor, monaco) => {
            editorRef.current = editor;
            const focusNextAction = editor.addAction({
              id: 'message-composer.focus-next',
              label: 'Focus Send Message Button',
              keybindings: [monaco.KeyCode.Escape],
              keybindingContext: 'editorTextFocus && !findWidgetVisible',
              run: () => {
                submitButton.current?.focus();
              },
            });
            const focusPreviousAction = editor.addAction({
              id: 'message-composer.focus-previous',
              label: 'Focus Previous Control',
              keybindings: [monaco.KeyMod.Shift | monaco.KeyCode.Escape],
              keybindingContext: 'editorTextFocus && !findWidgetVisible',
              run: () => {
                if (isFormatButtonDisabledRef.current) {
                  payloadTypeRadioGroup.current?.focus();
                } else {
                  formatButton.current?.focus();
                }
              },
            });
            editor.onDidDispose(() => {
              focusNextAction.dispose();
              focusPreviousAction.dispose();
            });
          }}
          value={formValues.payload}
          onChange={(value) => {
            setFormValues((s) => ({ ...s, payload: value ?? '' }));
          }}
        ></Editor>
      </div>

      <p
        id="composer-error"
        className="text-destructive-foreground text-sm"
        role="alert"
        aria-atomic="true"
      >
        {formError ?? ''}
      </p>

      <Button
        className="mt-3 cursor-pointer focus-visible:ring-4 focus-visible:ring-offset-2"
        type="submit"
        ref={submitButton}
      >
        Send Message
      </Button>
    </form>
  );
}
