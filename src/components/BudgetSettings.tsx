import { useState, type ReactNode } from 'react';
import { ChevronDownIcon, XMarkIcon } from '@heroicons/react/24/outline';
import type { ScenarioInputs } from '../engine/types.ts';
import { STATE_EFFECTIVE_RATES, STATE_DEFAULT_RATE } from '../engine/taxConstants2026.ts';
import { activePlanLabel } from '../engine/familyPlanning.ts';
import { Dialog } from './shared/Dialog.tsx';
import { FormattedNumberInput as NumberField } from './shared/FormattedNumberInput.tsx';
import { fmtCurrency } from './shared/formatters.ts';

interface Props {
  inputs: ScenarioInputs;
  example: boolean;
  onSave: (next: ScenarioInputs) => void;
  onClose: () => void;
  onReset: () => void;
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field-label"><span>{label}</span>{children}</label>;
}

export function BudgetSettings({ inputs, example, onClose, onSave, onReset }: Props) {
  const [draft, setDraft] = useState(inputs);
  const [reset, setReset] = useState(false);
  const set = (fields: Partial<ScenarioInputs>) => setDraft(old => ({ ...old, ...fields }));
  const rate = (key: 'down_payment_pct' | 'apr' | 'property_tax_rate_annual' | 'insurance_rate_annual' | 'maintenance_rate_annual') =>
    <NumberField suffix="%" max={100} precision={3} value={draft[key] * 100} onChange={v => set({ [key]: v / 100 })} />;
  const manual = draft.expense_builder?.mode === 'manual';
  const states = Array.from(new Set([...Object.keys(STATE_EFFECTIVE_RATES), draft.state])).sort();
  const fallbackRate = STATE_EFFECTIVE_RATES[draft.state] ?? STATE_DEFAULT_RATE;

  return <Dialog label="Budget settings" className="settings-dialog" onClose={onClose}>
    <div className="settings-surface">
      <header className="dialog-heading"><h2>Budget settings</h2><button className="icon-button" aria-label="Close budget settings" onClick={onClose}><XMarkIcon /></button></header>
      <div className="settings-body">
        {example && <p className="sample-help">This budget starts with sample amounts. Enter your income, savings and mortgage terms here. Review living costs under “Edit budget”.</p>}
        <fieldset>
          <legend>Baseline annual income</legend>
          <div className="fields">
            <Field label="Earner 1"><NumberField prefix="$" value={draft.earner1_wages_annual} onChange={v => set({ earner1_wages_annual: v })} max={20_000_000} precision={0} /></Field>
            <Field label="Earner 2"><NumberField prefix="$" value={draft.earner2_wages_annual} onChange={v => set({ earner2_wages_annual: v })} max={20_000_000} precision={0} /></Field>
          </div>
          <p className="field-help"><strong>Baseline household income {fmtCurrency(draft.earner1_wages_annual + draft.earner2_wages_annual)}/yr.</strong> Enter pay before taxes. Saving sets your baseline and leaves what-if income unchanged. Use “Reset to baseline” on the main screen to copy both salaries.</p>
        </fieldset>
        <fieldset>
          <legend>Baseline monthly budget</legend>
          <div className="fields">
            <Field label="Pre-tax retirement"><NumberField prefix="$" value={draft.pre_tax_retirement_monthly} onChange={v => set({ pre_tax_retirement_monthly: v })} /></Field>
            <Field label="After-tax savings"><NumberField prefix="$" value={draft.after_tax_retirement_monthly} onChange={v => set({ after_tax_retirement_monthly: v })} /></Field>
            {manual && <Field label="Living costs"><NumberField prefix="$" value={draft.living_expenses_monthly} onChange={v => set({ living_expenses_monthly: v })} /></Field>}
          </div>
          <p className="field-help">Exclude savings already in living expenses. {manual ? 'Use “Edit budget” to set up separate family plans.' : <>Use “Edit budget” to change {activePlanLabel(draft)} costs ({fmtCurrency(draft.living_expenses_monthly)}/mo).</>}</p>
        </fieldset>
        <fieldset>
          <legend>Home & mortgage</legend>
          <div className="fields three">
            <Field label="Down payment">{rate('down_payment_pct')}</Field>
            <Field label="Interest rate">{rate('apr')}</Field>
            <Field label="Loan term"><select value={draft.term_years} onChange={e => set({ term_years: Number(e.target.value) })}>{Array.from(new Set([10,15,20,25,30,40,draft.term_years])).sort((a,b) => a - b).map(term => <option key={term} value={term}>{term} years</option>)}</select></Field>
            <Field label="Property tax">{rate('property_tax_rate_annual')}</Field>
            <Field label="Insurance">{rate('insurance_rate_annual')}</Field>
            <Field label="Maintenance">{rate('maintenance_rate_annual')}</Field>
            <Field label="Monthly HOA"><NumberField prefix="$" value={draft.hoa_monthly} onChange={v => set({ hoa_monthly: v })} /></Field>
          </div>
          <p className="field-help">Property tax, insurance and maintenance are annual percentages of the home price. The down payment percentage stays fixed as prices change.</p>
        </fieldset>
        <details className="tax-settings">
          <summary>Tax & payroll <span>{draft.state} · {draft.filing_status === 'MFJ' ? 'Joint' : 'Single'}</span><ChevronDownIcon /></summary>
          <div className="fields">
            <Field label="Filing status"><select value={draft.filing_status} onChange={e => set({ filing_status: e.target.value as ScenarioInputs['filing_status'] })}><option value="MFJ">Married filing jointly</option><option value="SINGLE">Single</option></select></Field>
            <Field label="State"><select value={draft.state} onChange={e => set({ state: e.target.value, state_effective_rate_override: undefined })}>{states.map(state => <option key={state} value={state}>{state}</option>)}</select></Field>
          </div>
          {draft.filing_status === 'SINGLE' && <p className="field-help">Both earners are taxed on one single return. Separate returns are not modeled.</p>}
          <Field label="Other pre-tax deductions per year"><NumberField prefix="$" value={draft.other_pre_tax_deductions_annual} onChange={v => set({ other_pre_tax_deductions_annual: v })} /></Field>
          <label className="check-label"><input type="checkbox" checked={draft.state_effective_rate_override !== undefined} onChange={e => set({ state_effective_rate_override: e.target.checked ? fallbackRate : undefined })} />Customize state effective income tax rate</label>
          {draft.state_effective_rate_override !== undefined && <Field label="State effective rate"><NumberField suffix="%" max={100} precision={3} value={draft.state_effective_rate_override * 100} onChange={v => set({ state_effective_rate_override: v / 100 })} /></Field>}
          {draft.state === 'WA' && <div className="fields">{([1,2] as const).map(i => <div key={i}>
            <h3>Earner {i}</h3>
            <label className="check-label"><input type="checkbox" aria-label={`Earner ${i} PFML exempt or paid by employer`} checked={draft[`earner${i}_pfml_exempt`]} onChange={e => set({ [`earner${i}_pfml_exempt`]: e.target.checked })} />PFML exempt or paid by employer</label>
            <label className="check-label"><input type="checkbox" aria-label={`Earner ${i} WA Cares exempt`} checked={draft[`earner${i}_wa_cares_exempt`]} onChange={e => set({ [`earner${i}_wa_cares_exempt`]: e.target.checked })} />WA Cares exempt</label>
          </div>)}</div>}
        </details>
        {reset ? <div className="notice"><p>Replace this budget and its spending changes with the examples?</p><div className="button-row"><button className="button small" onClick={onReset}>Use examples</button><button className="text-button" onClick={() => setReset(false)}>Keep budget</button></div></div>
          : <button className="text-button reset-link" onClick={() => setReset(true)}>Reset to examples</button>}
      </div>
      <footer className="settings-actions"><button className="button" onClick={onClose}>Cancel</button><button className="button primary" onClick={() => onSave(draft)}>Save settings</button></footer>
    </div>
  </Dialog>;
}
