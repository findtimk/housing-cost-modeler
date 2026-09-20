import { useState } from 'react';
interface Props {
  value: number;
  onChange: (value: number) => void;
  prefix?: string;
  suffix?: string;
  min?: number;
  max?: number;
  className?: string;
  'aria-label'?: string;
}
const format = (value: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value);
export function FormattedNumberInput({ value, onChange, prefix, suffix, min = 0, max = 1e12, className, 'aria-label': label }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  return <div className={className ? 'flex items-center gap-1' : 'number-field'}>
    {prefix && <span className="number-affix">{prefix}</span>}
    <input type="text" inputMode="decimal" aria-label={label} className={className ?? 'number-control'}
      value={draft ?? format(value)}
      onFocus={event => event.target.select()}
      onChange={event => {
        const raw = event.target.value.replace(/,/g, '');
        if (!/^-?\d*\.?\d*$/.test(raw)) return;
        setDraft(raw);
        const parsed = Number(raw);
        if (raw !== '' && raw !== '-' && Number.isFinite(parsed) && parsed >= min && parsed <= max) onChange(parsed);
      }}
      onBlur={() => {
        if (draft !== null) {
          const parsed = Number(draft);
          if (Number.isFinite(parsed)) onChange(Math.max(min, Math.min(max, parsed)));
        }
        setDraft(null);
      }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
    {suffix && <span className="number-affix">{suffix}</span>}
  </div>;
}
