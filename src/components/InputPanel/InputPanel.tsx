import { useState, useEffect, useRef, type ReactNode } from 'react';
import { useAppContext } from '../../context/useAppContext.ts';
import { getActiveExpenseScenario, isCategoryExpenseMode } from '../../engine/expenseBuilder.ts';
import { STATE_EFFECTIVE_RATES } from '../../engine/taxConstants2026.ts';
import { FormattedNumberInput } from '../shared/FormattedNumberInput.tsx';
import { fmtCurrency } from '../shared/formatters.ts';
import { ArrowPathIcon, ChevronDownIcon } from '@heroicons/react/24/outline';

function Section({ title, summary, open = false, children }: { title: string; summary?: string; open?: boolean; children: ReactNode }) {
  return <details data-section={title} className="input-section" open={open || undefined}>
    <summary><span>{title}{summary && <small>{summary}</small>}</span><ChevronDownIcon /></summary>
    <div className="section-fields">{children}</div>
  </details>;
}
function Field({ label, children, help }: { label: string; children: ReactNode; help?: string }) {
  return <label className="field-label"><span>{label}</span>{children}{help && <small className="field-help">{help}</small>}</label>;
}
function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className="check-label"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />{label}</label>;
}
export function InputPanel() {
  const { inputs, setInputs, updateInput, gridConfig, updateGridConfig, purchasePlan, setCashDialogOpen,
    resetDefaults, setExpenseBuilderOpen, inputFocus, inputReviewStatus, markInputsReviewed } = useAppContext();
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!inputFocus) return;
    const section = [...(panelRef.current?.querySelectorAll<HTMLDetailsElement>('details[data-section]') ?? [])]
      .find(item => item.dataset.section === inputFocus.section);
    if (!section) return;
    section.open = true;
    // Wait until a mobile input dialog has entered the top layer before focusing.
    const frame = requestAnimationFrame(() => {
      section.scrollIntoView({ block: 'start' });
      section.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [inputFocus]);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingExpense, setPendingExpense] = useState<number | null>(null);
  const categoryMode = isCategoryExpenseMode(inputs.expense_builder);
  const expenseScenario = getActiveExpenseScenario(inputs.expense_builder);
  const income = inputs.earner1_wages_annual + inputs.earner2_wages_annual;
  const percentage = (key: 'down_payment_pct' | 'apr' | 'property_tax_rate_annual' | 'insurance_rate_annual' | 'maintenance_rate_annual') =>
    <FormattedNumberInput value={inputs[key] * 100} onChange={v => updateInput(key, v / 100)} suffix="%" max={100} />;
  return <div className="input-panel" ref={panelRef}>
    <div className="panel-label"><span>Your budget inputs</span><button className="text-button" onClick={() => setConfirmReset(!confirmReset)} aria-label="Reset budget inputs"><ArrowPathIcon />Reset</button></div>
    {confirmReset && <div className="notice"><p>Replace your saved inputs with example values?</p><div className="button-row"><button className="button small" onClick={() => { resetDefaults(); setConfirmReset(false); }}>Use examples</button><button className="text-button" onClick={() => setConfirmReset(false)}>Cancel</button></div></div>}
    {inputReviewStatus !== 'reviewed' && <div className="input-review"><strong>{inputReviewStatus === 'example' ? 'Start with your numbers' : 'Review your saved numbers'}</strong><p>Check income, living costs, savings, and home costs below. Results update as you edit.</p><button className="text-button" onClick={markInputsReviewed}>I’ve reviewed these inputs</button></div>}
    <Section title="Household income" summary={`${fmtCurrency(income)} / year`} open>
      <Field label="Earner 1 · annual wages"><FormattedNumberInput value={inputs.earner1_wages_annual} onChange={v => updateInput('earner1_wages_annual', v)} prefix="$" max={20_000_000} /></Field>
      <Field label="Earner 2 · annual wages"><FormattedNumberInput value={inputs.earner2_wages_annual} onChange={v => updateInput('earner2_wages_annual', v)} prefix="$" max={20_000_000} /></Field>
      <p className="field-help">Use income you want the home to work on. Enter 0 for an earner without wages. Taxes use each person’s actual share.</p>
    </Section>
    <Section title="Living costs & savings" summary="Monthly commitments to protect" open>
      <Field label="Living costs"><FormattedNumberInput value={inputs.living_expenses_monthly} onChange={v => categoryMode ? setPendingExpense(v) : updateInput('living_expenses_monthly', v)} prefix="$" suffix="/mo" /></Field>
      <button className="expense-link" onClick={() => setExpenseBuilderOpen(true)}><span>{categoryMode ? expenseScenario?.label : 'Manual estimate'}</span><strong>Family & lifestyle ↗</strong></button>
      {pendingExpense !== null && <div className="notice"><p>Use {fmtCurrency(pendingExpense)}/mo as a manual total?</p><div className="button-row"><button className="button small" onClick={() => {
        setInputs({ ...inputs, living_expenses_monthly: pendingExpense, expense_builder: inputs.expense_builder ? { ...inputs.expense_builder, mode: 'manual', last_manual_living_expenses_monthly: pendingExpense } : undefined });
        setPendingExpense(null);
      }}>Use total</button><button className="text-button" onClick={() => setPendingExpense(null)}>Keep categories</button></div></div>}
      <Field label="Pre-tax retirement"><FormattedNumberInput value={inputs.pre_tax_retirement_monthly} onChange={v => updateInput('pre_tax_retirement_monthly', v)} prefix="$" suffix="/mo" /></Field>
      <Field label="After-tax savings" help="Investing and other goals, excluding savings already in living expenses."><FormattedNumberInput value={inputs.after_tax_retirement_monthly} onChange={v => updateInput('after_tax_retirement_monthly', v)} prefix="$" suffix="/mo" /></Field>
      <Field label="Monthly cushion" help="Unallocated breathing room after all spending and savings. This is separate from cash reserves."><FormattedNumberInput value={gridConfig.surplus_threshold} onChange={v => updateGridConfig('surplus_threshold', v)} prefix="$" suffix="/mo" /></Field>
    </Section>
    <Section title="Home & mortgage" summary={`${inputs.down_payment_pct * 100}% down · ${Number((inputs.apr * 100).toFixed(3))}% rate`}>
      <Field label="Home price to test"><FormattedNumberInput value={inputs.home_price} onChange={v => updateInput('home_price', v)} prefix="$" /></Field>
      <Field label="Down payment">{percentage('down_payment_pct')}</Field>
      <p className="field-help">The percentage stays fixed as price changes, so the cash down payment changes too.</p>
      <Field label="Mortgage interest rate">{percentage('apr')}</Field>
      <Field label="Loan term"><select value={inputs.term_years} onChange={e => updateInput('term_years', Number(e.target.value))}>{Array.from(new Set([15, 20, 25, 30, inputs.term_years])).sort((a, b) => a - b).map(term => <option key={term} value={term}>{term} years</option>)}</select></Field>
      <Field label="Property tax · annual">{percentage('property_tax_rate_annual')}</Field>
      <Field label="Insurance · annual">{percentage('insurance_rate_annual')}</Field>
      <Field label="Maintenance reserve · annual">{percentage('maintenance_rate_annual')}</Field>
      <p className="field-help">Annual costs are percentages of the home price. Replace example rates with property estimates.</p>
      <Field label="HOA"><FormattedNumberInput value={inputs.hoa_monthly} onChange={v => updateInput('hoa_monthly', v)} prefix="$" suffix="/mo" /></Field>
    </Section>
    <Section title="Upfront cash" summary={purchasePlan.enabled ? `${fmtCurrency(purchasePlan.available_cash)} available` : 'Optional · not included'}>
      <p className="field-help">Check your down payment, closing and moving costs, and the cash you want to keep.</p>
      <button className="button small full" onClick={() => setCashDialogOpen(true)}>{purchasePlan.enabled ? 'Edit upfront cash' : 'Check upfront costs'}</button>
      {purchasePlan.enabled && <p className="field-help">Included in your home-price limit. {fmtCurrency(purchasePlan.retained_reserves)} in reserves protected.</p>}
    </Section>
    <Section title="Tax & payroll" summary={`${inputs.state} · ${inputs.filing_status === 'MFJ' ? 'Married filing jointly' : 'Single'}`}>
      <Field label="Filing status"><select value={inputs.filing_status} onChange={e => updateInput('filing_status', e.target.value as 'MFJ' | 'SINGLE')}><option value="MFJ">Married filing jointly</option><option value="SINGLE">Single</option></select></Field>
      {inputs.filing_status === 'SINGLE' && inputs.earner2_wages_annual > 0 && <p className="notice">Both wages are taxed as one Single return. Separate tax returns are not modeled.</p>}
      <Field label="State"><select value={inputs.state} onChange={e => updateInput('state', e.target.value)}>{Object.keys(STATE_EFFECTIVE_RATES).sort().map(state => <option key={state}>{state}</option>)}</select></Field>
      <Field label="Other pre-tax payroll deductions · annual" help="Cash withheld from pay, excluding retirement. Reduces income taxes and spendable cash; payroll taxes remain on gross wages."><FormattedNumberInput value={inputs.other_pre_tax_deductions_annual} onChange={v => updateInput('other_pre_tax_deductions_annual', v)} prefix="$" /></Field>
      <Check label="Customize state effective tax rate" checked={inputs.state_effective_rate_override !== undefined} onChange={on => updateInput('state_effective_rate_override', on ? (STATE_EFFECTIVE_RATES[inputs.state] ?? 0.05) : undefined)} />
      {inputs.state_effective_rate_override !== undefined && <Field label="State effective rate"><FormattedNumberInput value={inputs.state_effective_rate_override * 100} onChange={v => updateInput('state_effective_rate_override', v / 100)} suffix="%" max={100} /></Field>}
      {inputs.state === 'WA' && <div className="space-y-3">{([1, 2] as const).map(earner => <div key={earner} className="space-y-2">
        <Check label={`Earner ${earner}: PFML exempt / employer-paid`} checked={inputs[`earner${earner}_pfml_exempt`]} onChange={v => updateInput(`earner${earner}_pfml_exempt`, v)} />
        <Check label={`Earner ${earner}: WA Cares exempt`} checked={inputs[`earner${earner}_wa_cares_exempt`]} onChange={v => updateInput(`earner${earner}_wa_cares_exempt`, v)} />
      </div>)}</div>}
    </Section>
    <p className="panel-footnote">Saved on this device. Start with your own income, spending, and loan estimates.</p>
  </div>;
}
