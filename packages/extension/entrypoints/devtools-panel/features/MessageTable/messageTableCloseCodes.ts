export type MessageTableCloseCodeItem = {
  code: number;
  label: string;
};

export const messageTableCloseCodeItems: readonly Readonly<MessageTableCloseCodeItem>[] = [
  { code: 1000, label: 'Normal Closure' },
  { code: 1001, label: 'Going Away' },
  { code: 1002, label: 'Protocol Error' },
  { code: 1003, label: 'Unsupported Data' },
  { code: 1005, label: 'No Status Received' },
  { code: 1006, label: 'Abnormal Closure' },
  { code: 1007, label: 'Invalid Frame Payload Data' },
  { code: 1008, label: 'Policy Violation' },
  { code: 1009, label: 'Message Too Big' },
  { code: 1010, label: 'Mandatory Extension' },
  { code: 1011, label: 'Internal Error' },
  { code: 1012, label: 'Service Restart' },
  { code: 1013, label: 'Try Again Later' },
  { code: 1014, label: 'Bad Gateway' },
  { code: 1015, label: 'TLS Handshake' },
];
