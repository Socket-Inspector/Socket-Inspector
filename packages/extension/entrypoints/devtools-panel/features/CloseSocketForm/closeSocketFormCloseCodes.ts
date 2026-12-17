export type CloseSocketFormCloseCode =
  | '1000'
  | '1001'
  | '1002'
  | '1003'
  | '1007'
  | '1008'
  | '1009'
  | '1010'
  | '1011';

export type CloseSocketFormCloseCodeItem = {
  code: CloseSocketFormCloseCode;
  label: string;
};

export const closeSocketFormCloseCodeItems: readonly Readonly<CloseSocketFormCloseCodeItem>[] = [
  { code: '1000', label: 'Normal Closure' },
  { code: '1001', label: 'Going Away' },
  { code: '1002', label: 'Protocol Error' },
  { code: '1003', label: 'Unsupported Data' },
  { code: '1007', label: 'Invalid Frame Payload Data' },
  { code: '1008', label: 'Policy Violation' },
  { code: '1009', label: 'Message Too Big' },
  { code: '1011', label: 'Internal Error' },
];
