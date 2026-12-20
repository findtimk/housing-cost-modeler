import { useState } from 'react';

interface Props {
  value: number;
  onChange: (value: number) => void;
  prefix?: string;
  suffix?: string;
  min?: number;
  max?: number;
  precision?: number;
  'aria-label'?: string;
}
function format(value: number, precision: number) {
  return value.toLocaleString('en-US', { maximumFractionDigits: precision });
}

export function FormattedNumberInput({ value, onChange, prefix, suffix, min = 0, max = 1e12, precision = 2, 'aria-label': label }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const parsed = Number(draft);
  const outside = draft !== null && draft !== '' && (parsed > max || parsed < min);
  return <div className="numeric">
    <div className="number-field">
      {prefix && <span className="number-affix">{prefix}</span>}
      <input type="text" inputMode={precision === 0 ? 'numeric' : 'decimal'} aria-label={label} className="number-control"
        aria-invalid={outside || undefined} autoComplete="off" value={draft ?? format(value, precision)}
        onFocus={event => event.target.select()}
        onChange={event => {
          const raw = event.target.value.replace(/[$,\s]/g, '');
          if (!/^\d*\.?\d*$/.test(raw) || (precision === 0 && raw.includes('.')) || (raw.split('.')[1]?.length ?? 0) > precision) return;
          setDraft(raw);
          const next = Number(raw);
          if (raw !== '' && next !== value && Number.isFinite(next) && next >= min && next <= max) onChange(next);
        }}
        onBlur={() => {
          if (outside && Number.isFinite(parsed)) {
            const clamped = Math.max(min, Math.min(max, parsed));
            if (clamped !== value) onChange(clamped);
          }
          setDraft(null);
        }}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
      {suffix && <span className="number-affix">{suffix}</span>}
    </div>
    {outside && <span className="range-error" role="alert">{format(min, precision)}–{format(max, precision)} only</span>}
  </div>;
}
