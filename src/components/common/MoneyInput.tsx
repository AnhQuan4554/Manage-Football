"use client";

import { useLayoutEffect, useRef, type ChangeEvent, type InputHTMLAttributes } from "react";
import { normalizeMoneyInput, parseMoneyInput, editThousands } from "@/lib/utils/format";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "defaultValue"> & {
  value?: string;
  defaultValue?: string | number;
  onChange?: (value: string) => void;
  thousands?: boolean;
};

export function MoneyInput({ thousands, value, defaultValue, onChange, ...props }: Props) {
  if (thousands && value !== undefined) {
    return <ThousandsInput {...props} value={value} onChange={onChange} />;
  }
  const sharedProps = {
    ...props,
    inputMode: "numeric" as const,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      onChange?.(normalizeMoneyInput(event.target.value));
    },
  };

  if (value !== undefined) {
    return <input {...sharedProps} value={value} />;
  }

  return <input {...sharedProps} defaultValue={normalizeMoneyInput(defaultValue)} />;
}

// Keep the form value in VND. Only the editable prefix is expressed in thousands.
function ThousandsInput({ value, onChange, ...props }: Props & { value: string }) {
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const splitAt = value ? Math.max(0, value.length - 4) : 0;
  useLayoutEffect(() => {
    if (caret.current === null || !input.current) return;
    const end = Math.min(splitAt, caret.current);
    input.current.setSelectionRange(end, end);
    caret.current = null;
  });
  function clamp(el: HTMLInputElement) {
    const start = el.selectionStart ?? 0;
    if (start === el.selectionEnd && start > splitAt) el.setSelectionRange(splitAt, splitAt);
  }
  function change(el: HTMLInputElement) {
    const { formatted, pos } = editThousands(value, el.value, el.selectionStart ?? el.value.length);
    caret.current = pos;
    onChange?.(formatted);
    if (formatted === value) {
      el.setSelectionRange(pos, pos);
      caret.current = null;
    }
  }
  return (
    <input
      {...props}
      ref={input}
      value={value}
      inputMode="numeric"
      onFocus={(e) => clamp(e.currentTarget)}
      onSelect={(e) => clamp(e.currentTarget)}
      onClick={(e) => clamp(e.currentTarget)}
      onPaste={(e) => {
        const text = e.clipboardData.getData("text").trim();
        if (!/^\d{1,3}(\.\d{3})+$/.test(text)) return;
        e.preventDefault();
        const amount = parseMoneyInput(text);
        if (amount <= 999999999999) {
          caret.current = text.length;
          onChange?.(normalizeMoneyInput(amount));
        }
      }}
      onChange={(e) => change(e.currentTarget)}
    />
  );
}
