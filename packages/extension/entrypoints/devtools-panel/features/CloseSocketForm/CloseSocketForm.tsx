import { useState } from 'react';
import { CloseCodeSelect } from './CloseCodeSelect';
import type { CloseSocketFormCloseCode } from './closeSocketFormCloseCodes';
import { Button } from '@socket-inspector/shadcn/Button';
import { CloseReasonInput } from './CloseReasonInput';
import { FieldGroup } from '@socket-inspector/shadcn/Field';
import type { SocketDetails } from '@/utils/sharedTypes/sharedTypes';

export type CloseSocketFormSubmitData = {
  code: number;
  reason?: string;
};

export type CloseSocketFormProps = {
  socketStatus: SocketDetails['status'];
  headingId: string;
  onSubmit: (data: CloseSocketFormSubmitData) => void;
};

type CloseSocketFormState = {
  code: CloseSocketFormCloseCode;
  reason: string;
};

export function CloseSocketForm({ socketStatus, headingId, onSubmit }: CloseSocketFormProps) {
  const [formState, setFormState] = useState<CloseSocketFormState>({
    code: '1000',
    reason: '',
  });

  const isClosed = socketStatus === 'CLOSED';

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (isClosed) {
          return;
        }
        const submitData: CloseSocketFormSubmitData = {
          code: parseInt(formState.code),
        };
        if (formState.reason) {
          submitData.reason = formState.reason;
        }
        onSubmit(submitData);
      }}
    >
      <div className="space-y-4">
        <div>
          <h3 id={headingId} className="text-base font-semibold">
            Close Connection
          </h3>
          <p className="text-muted-foreground mt-1 text-sm">
            {isClosed
              ? 'This connection is already closed'
              : 'The client gets your code and reason'}
          </p>
        </div>
        <FieldGroup className="gap-3">
          <CloseCodeSelect
            value={formState.code}
            disabled={isClosed}
            onChange={(value) => {
              setFormState({ ...formState, code: value });
            }}
          ></CloseCodeSelect>
          <CloseReasonInput
            value={formState.reason}
            disabled={isClosed}
            onChange={(value) => {
              setFormState({ ...formState, reason: value });
            }}
          ></CloseReasonInput>
        </FieldGroup>
        <Button className="w-full cursor-pointer" type="submit" disabled={isClosed}>
          {isClosed ? 'Connection Closed' : 'Close Connection'}
        </Button>
      </div>
    </form>
  );
}
