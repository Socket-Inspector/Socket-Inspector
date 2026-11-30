export type PatchOptions = {
  onSocket: (socket: InterceptedSocket) => SocketObserver | void;
  onError?: (error: unknown) => void;
};

export type WebSocketPatch = {
  restore: () => void;
};

export type SocketObserver = {
  onOpen?: () => void;
  onMessage?: (message: InterceptedMessage) => MessageDecision;
  onClose?: (details: CloseDetails) => void;
};

export type InterceptedSocket = {
  readonly url: string;
  readonly readyState: number;
  sendToServer: (data: string | ArrayBuffer | ArrayBufferView | Blob) => ActionResult<SendError>;
  sendToClient: (data: string | ArrayBuffer) => ActionResult<SendError>;
  close: (options?: CloseOptions) => ActionResult<CloseError>;
};

export type CloseOptions = {
  code?: number;
  reason?: string;
};

export type MessageDirection = 'client-to-server' | 'server-to-client';

export type InterceptedMessage =
  | { direction: MessageDirection; type: 'text'; data: string }
  | { direction: MessageDirection; type: 'binary'; byteLength: number };

export type MessageDecision = 'pass' | 'block';

export type CloseDetails = {
  code: number;
  reason: string;
  wasClean: boolean;
};

export type ActionResult<E extends ActionError> = { ok: true } | { ok: false; error: E };

export type SendError = 'NOT_OPEN' | 'DETACHED';

export type CloseError =
  | 'ALREADY_CLOSING'
  | 'INVALID_CLOSE_CODE'
  | 'INVALID_CLOSE_REASON'
  | 'DETACHED';

export type ActionError = SendError | CloseError;
