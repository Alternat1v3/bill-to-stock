import { useState } from 'react';

type Props = { value: number | null; onChange: (value: number | null) => void; label?: string };

/** Keeps what is typed ("12." on the way to "12.5") and passes on a number, or null when empty. */
export function NumberField({ value, onChange, label }: Props) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      className="number"
      inputMode="decimal"
      aria-label={label}
      value={typed ?? (value === null ? '' : value.toLocaleString('en-US', { maximumFractionDigits: 6 }))}
      onChange={(e) => {
        const text = e.target.value.replaceAll(',', '');
        if (!/^\d*\.?\d*$/.test(text)) return;
        setTyped(text);
        onChange(text === '' || text === '.' ? null : Number(text));
      }}
      onFocus={() => setTyped(value === null ? '' : String(value))}
      onBlur={() => setTyped(null)}
    />
  );
}
