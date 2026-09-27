import { useId, useState } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { createIncomeRangeDraft, EMPTY_INCOME_RANGE, INCOME_RANGE_FIELDS, parseIncomeRangeDraft, type IncomeRange, type IncomeRangeField } from '../engine/incomeRange.ts';
import type { ScenarioInputs } from '../engine/types.ts';
import { Dialog } from './shared/Dialog.tsx';
import { fmtCurrency } from './shared/formatters.ts';

export function IncomeRangeDialog({ range, inputs, onApply, onClose }: {
  range: IncomeRange; inputs: ScenarioInputs; onApply: (range: IncomeRange) => void; onClose: () => void;
}) {
  const [draft, setDraft] = useState(() => createIncomeRangeDraft(range));
  const [submitted, setSubmitted] = useState(false);
  const id = useId();
  const parsed = parseIncomeRangeDraft(draft, inputs);
  const expected = inputs.earner1_wages_annual + inputs.earner2_wages_annual;
  function field(key: IncomeRangeField, label: string, autofocus = false) {
    const error = submitted ? parsed.errors[key] : undefined;
    return <div className="upfront-cash-field">
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <div className="number-field"><span className="number-affix" aria-hidden="true">$</span><input
        id={`${id}-${key}`} name={key} aria-label={`${label} · Earner ${key.endsWith('1') ? '1' : '2'}`}
        inputMode="decimal" className="number-control" autoComplete="off" placeholder="Enter annual wages"
        data-dialog-autofocus={autofocus ? '' : undefined} value={draft[key]}
        aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-${key}-error` : undefined}
        onChange={event => setDraft(prev => ({ ...prev, [key]: event.target.value }))} /></div>
      {error && <p id={`${id}-${key}-error`} className="upfront-cash-error" role="alert">{error}</p>}
    </div>;
  }
  return <Dialog label="Your income range" className="upfront-cash-dialog income-range-dialog" onClose={onClose}>
    <div className="dialog-surface">
      <div className="dialog-heading"><h2>Your income range</h2><button type="button" className="icon-button" aria-label="Close income range" onClick={onClose}><XMarkIcon /></button></div>
      <form className="upfront-cash-form" noValidate onSubmit={event => {
        event.preventDefault();
        if (!parsed.valid) {
          setSubmitted(true);
          const first = INCOME_RANGE_FIELDS.find(key => parsed.errors[key]);
          event.currentTarget.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
          return;
        }
        onApply(parsed.range); onClose();
      }}>
        <div className="upfront-cash-body">
          <p className="upfront-cash-intro">Your budget uses <strong>{fmtCurrency(expected)}/year expected income</strong>. Test what happens if less comes in, with the same spending and savings.</p>
          <div className="income-definitions"><p><strong>Dependable:</strong> wages you want to rely on, such as base salary. Leave out bonuses or equity you consider uncertain.</p><p><strong>Lower-income year:</strong> a downside you choose, such as reduced hours or one income stopping. Enter 0 for an earner with no wages.</p></div>
          {[1, 2].map(earner => <fieldset className="income-earner" key={earner}>
            <legend>Earner {earner} <span>Expected: {fmtCurrency(earner === 1 ? inputs.earner1_wages_annual : inputs.earner2_wages_annual)}/year</span></legend>
            <div className="upfront-cash-fields">{field(earner === 1 ? 'dependable1' : 'dependable2', 'Dependable wages', earner === 1)}{field(earner === 1 ? 'lower1' : 'lower2', 'Lower-income wages')}</div>
          </fieldset>)}
          {parsed.valid && <p className="income-variable-note">Expected income includes {fmtCurrency(expected - parsed.range.dependable1! - parsed.range.dependable2!)} above your dependable wages, such as bonuses or equity you choose to include.</p>}
          <p className="footnote">Expected wages are edited in Household income. These scenarios use each earner’s amounts for taxes. Annual wages are spread over 12 months; payment timing is not modeled.</p>
        </div>
        <div className="upfront-cash-actions">
          {INCOME_RANGE_FIELDS.some(key => range[key] !== null) && <button type="button" className="text-button" onClick={() => { onApply({ ...EMPTY_INCOME_RANGE }); onClose(); }}>Clear range</button>}
          <div className="button-row"><button type="button" className="button" onClick={onClose}>Cancel</button><button type="submit" className="button primary">Apply range</button></div>
        </div>
      </form>
    </div>
  </Dialog>;
}
