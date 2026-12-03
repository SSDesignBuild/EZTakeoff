import { useState, type ComponentPropsWithoutRef } from 'react';

type NumberInputProps = Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'value' | 'onChange'> & {
  value: number;
  onValueChange: (value: number) => void;
};

export function DraftNumberInput({ value, onValueChange, onBlur, onFocus, ...props }: NumberInputProps) {
  const [draft, setDraft] = useState<string>();
  return <input {...props} type="number" value={draft ?? String(value)}
    inputMode={props.inputMode ?? (Number(props.step ?? 1) < 1 ? 'decimal' : 'numeric')}
    onFocus={event => { event.currentTarget.select(); onFocus?.(event); }}
    onChange={event => {
      setDraft(event.currentTarget.value);
      if (Number.isFinite(event.currentTarget.valueAsNumber)) onValueChange(event.currentTarget.valueAsNumber);
    }}
    onBlur={event => { setDraft(undefined); onBlur?.(event); }}/>;
}
