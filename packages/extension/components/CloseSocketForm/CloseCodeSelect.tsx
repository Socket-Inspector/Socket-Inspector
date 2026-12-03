import { Field, FieldLabel } from '@socket-inspector/shadcn/Field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@socket-inspector/shadcn/Select';
import {
  type CloseSocketFormCloseCode,
  closeSocketFormCloseCodeItems,
} from './closeSocketFormCloseCodes';

export type CloseCodeSelectProps = {
  value: CloseSocketFormCloseCode;
  onChange: (newValue: CloseSocketFormCloseCode) => void;
  disabled?: boolean;
};

export function CloseCodeSelect({ value, onChange, disabled }: CloseCodeSelectProps) {
  return (
    <Field>
      <FieldLabel>Close Code</FieldLabel>
      <Select
        value={value}
        onValueChange={(newValue) => {
          onChange(newValue as CloseSocketFormCloseCode);
        }}
        disabled={disabled}
      >
        <SelectTrigger>
          <SelectValue placeholder="1000"></SelectValue>
        </SelectTrigger>
        <SelectContent side="bottom">
          {closeSocketFormCloseCodeItems.map((item) => (
            <SelectItem key={item.code} value={item.code}>
              {item.code} <span className="text-muted-foreground">{item.label}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
