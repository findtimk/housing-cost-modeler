import { useAppContext } from '../../context/useAppContext.ts';
import { computeBreakEvenIncome } from '../../engine/cashflowEngine.ts';
import { computeBudget } from '../../engine/planningEngine.ts';
import { splitIncome } from '../../engine/incomeSplit.ts';
import { computeExpenseBucketTotal, getActiveExpenseScenario, isCategoryExpenseMode } from '../../engine/expenseBuilder.ts';
import { fmtCurrency, fmtPercentExact } from '../shared/formatters.ts';
import { ArrowLeftIcon, CalculatorIcon } from '@heroicons/react/24/outline';
import { PlanContext } from '../FamilyComparison.tsx';
import { InputReviewCue } from '../shared/InputReviewCue.tsx';
import { computeChildTotal } from '../../engine/familyCosts.ts';

function Row({ label, value, total = false }: { label: string; value: number; total?: boolean }) {
  return <div className={`ledger-row ${total ? 'ledger-total' : ''}`}><span>{label}</span><strong>{fmtCurrency(value)}</strong></div>;
}
export function ScenarioView() {
  const { inputs, selectedCell, gridConfig, purchasePlan, toggleAudit, setActiveView, setInputs, showBaseline } = useAppContext();
  const split = selectedCell ? splitIncome(selectedCell.income, inputs.earner1_wages_annual, inputs.earner2_wages_annual) : [inputs.earner1_wages_annual, inputs.earner2_wages_annual];
  const scenarioInputs = { ...inputs, earner1_wages_annual: split[0], earner2_wages_annual: split[1], home_price: selectedCell?.price ?? inputs.home_price };
  const b = computeBudget(scenarioInputs, gridConfig.surplus_threshold, purchasePlan);
  const r = b.result;
  const income = r.tax.wages_annual;
  const requiredIncome = computeBreakEvenIncome(scenarioInputs, r.housing.housing_total_monthly, gridConfig.surplus_threshold);
  const breakEven = computeBreakEvenIncome(scenarioInputs, r.housing.housing_total_monthly);
  const isBaseline = scenarioInputs.home_price === inputs.home_price && scenarioInputs.earner1_wages_annual === inputs.earner1_wages_annual && scenarioInputs.earner2_wages_annual === inputs.earner2_wages_annual;
  const expenseScenario = getActiveExpenseScenario(inputs.expense_builder);
  const baselineIncome = inputs.earner1_wages_annual + inputs.earner2_wages_annual;
  const returnView = selectedCell?.origin ?? (selectedCell ? 'grid' : 'budget');
  return <div className="view-stack">
    <button className="text-button back-link" onClick={() => setActiveView(returnView)}><ArrowLeftIcon />{returnView === 'grid' ? 'Back to Explore' : 'Back to Your budget'}</button>
    <div className="view-heading"><div><p className="eyebrow">{isBaseline ? 'Your budget inputs' : 'Exploring a scenario'}</p><h1>Home breakdown</h1><p>{fmtCurrency(scenarioInputs.home_price)} home · {fmtCurrency(income)} annual income</p></div><button className="button" onClick={toggleAudit}><CalculatorIcon />Show calculations</button></div>
    <InputReviewCue compact />
    <PlanContext compact />
    {!isBaseline && <div className="scenario-banner"><div><strong>This is a what-if scenario</strong><p>Your budget inputs stay at {fmtCurrency(baselineIncome)} income and a {fmtCurrency(inputs.home_price)} home.</p></div><button className="button small" onClick={() => { setInputs(scenarioInputs); showBaseline(); }}>Use these budget inputs</button></div>}
    <div className="scenario-kpis compact-kpis">
      <div className="card metric-card"><span>Left at this home price / month</span><strong>{fmtCurrency(r.surplus_monthly)}</strong><p className={`fit-status ${b.monthlyFits ? 'fits' : 'short'}`}>{b.monthlyFits ? `${fmtCurrency(b.monthlyGap)} above your cushion` : `${fmtCurrency(-b.monthlyGap)} below your cushion`}</p></div>
      <div className="card metric-card"><span>Total housing / month</span><strong>{fmtCurrency(r.housing.housing_total_monthly)}</strong><p>Mortgage, tax, insurance, HOA & maintenance</p></div>
      <div className="card metric-card"><span>Income to keep your cushion</span><strong>{Number.isFinite(requiredIncome) ? fmtCurrency(requiredIncome) : 'Above $20M'}</strong><p>Annual wages at this earner split; rounded up to $1,000</p></div>
    </div>
    {scenarioInputs.down_payment_pct < 0.2 && <div className="notice">Mortgage insurance is not modeled below 20% down. These monthly results are provisional.</div>}
    <div className="breakdown-grid">
      <section className="card ledger"><div className="section-heading"><div><h2>Your monthly cash flow</h2></div></div>
        <Row label="Gross wages" value={r.gross_monthly} />
        <Row label="− Estimated taxes" value={r.tax.taxes_monthly} />
        <Row label="− Pre-tax retirement" value={scenarioInputs.pre_tax_retirement_monthly} />
        {scenarioInputs.other_pre_tax_deductions_annual > 0 && <Row label="− Other payroll deductions" value={scenarioInputs.other_pre_tax_deductions_annual / 12} />}
        <Row label="Take-home pay" value={b.spendable} total />
        <Row label="− Living costs" value={r.living_expenses_monthly} />
        <Row label="− After-tax savings" value={r.after_tax_retirement_monthly} />
        <Row label="− Total housing" value={r.housing.housing_total_monthly} />
        <Row label="Money left over" value={r.surplus_monthly} total />
        <div className="cushion-check"><span>Your monthly cushion</span><strong>{fmtCurrency(gridConfig.surplus_threshold)}</strong><p className={b.monthlyFits ? 'fits' : 'short'}>{b.monthlyFits ? 'Your monthly commitments and cushion are covered.' : `You need ${fmtCurrency(-b.monthlyGap)}/mo more room to preserve your cushion.`}</p></div>
      </section>
      <div className="view-stack">
        <section className="card ledger"><h2>What the home costs</h2><Row label="Mortgage principal & interest" value={r.housing.pi_monthly} /><Row label="Property tax" value={r.housing.property_tax_monthly} /><Row label="Insurance" value={r.housing.insurance_monthly} /><Row label="Maintenance reserve" value={r.housing.maintenance_monthly} /><Row label="HOA" value={r.housing.hoa_monthly} /><Row label="Total / month" value={r.housing.housing_total_monthly} total />
          <p className="footnote">{income > 0 ? `PITIA: ${fmtPercentExact(r.pitia_ratio)} of gross income. All-in: ${fmtPercentExact(r.all_in_ratio)}. These ratios are context; the monthly budget is evaluated against your cushion.` : 'Housing-to-income ratios are undefined with no wage income.'}</p>
        </section>
        <section className="card ledger"><h2>Upfront cash</h2><Row label="Down payment" value={scenarioInputs.home_price * scenarioInputs.down_payment_pct} />
          {purchasePlan.enabled ? <><Row label="Closing costs & setup" value={scenarioInputs.home_price * purchasePlan.closing_cost_pct + purchasePlan.setup_cost} /><Row label="Reserves to keep" value={purchasePlan.retained_reserves} /><Row label="Total cash required" value={b.cashRequired} total /><p className={`fit-status ${b.cashFits ? 'fits' : 'short'}`}>{b.cashFits ? `${fmtCurrency(b.cashGap ?? 0)} beyond protected reserves` : `${fmtCurrency(-(b.cashGap ?? 0))} more cash needed`}</p></> : <p className="field-help">{purchasePlan.cash_entered || purchasePlan.available_cash > 0 ? 'Upfront cash is not included; your saved amounts are kept.' : 'Upfront cash not entered.'} Open Upfront cash in Your budget inputs to check it.</p>}
        </section>
      </div>
    </div>
    <div className="breakdown-grid">
      <details className="card detail-disclosure"><summary>Tax estimate <span>{fmtCurrency(r.tax.taxes_monthly)}/mo</span></summary><div><Row label="Federal income tax" value={r.tax.federal_tax_annual / 12} /><Row label="Social Security" value={r.tax.ss_tax_annual / 12} /><Row label="Medicare & additional Medicare" value={(r.tax.medicare_tax_annual + r.tax.addl_medicare_tax_annual) / 12} /><Row label="State income tax" value={r.tax.state_tax_annual / 12} /><Row label="WA leave & Cares" value={(r.tax.pfml_tax_annual + r.tax.wa_cares_tax_annual) / 12} /><p className="field-help">Uses the standard deduction, simplified state tax, and annual wages spread evenly over 12 months. No tax credits, itemization, or bonus timing.</p></div></details>
      <details className="card detail-disclosure"><summary>Living costs <span>{fmtCurrency(r.living_expenses_monthly)}/mo</span></summary><div>{isCategoryExpenseMode(inputs.expense_builder) && expenseScenario ? <>
        {expenseScenario.shared_monthly !== undefined ? <Row label="Shared living costs" value={expenseScenario.shared_monthly} /> : expenseScenario.buckets.map(bucket => <Row key={bucket.id} label={bucket.label} value={computeExpenseBucketTotal(bucket)} />)}
        {expenseScenario.children?.filter(child => child.included).map(child => <Row key={child.id} label={`${child.label}${child.reviewed ? '' : ' · costs to review'}`} value={computeChildTotal(child)} />)}
        <p className="field-help">Child costs include any education savings entered in Family & lifestyle. Keep those amounts separate from After-tax savings.</p>
      </> : <p>Manual estimate. Open Family & lifestyle to itemize your living costs.</p>}</div></details>
    </div>
    <details className="estimate-details"><summary>Income thresholds & assumptions</summary><p>Break-even income is {Number.isFinite(breakEven) ? fmtCurrency(breakEven) : 'above $20M'} per year with $0 left over. Keeping your {fmtCurrency(gridConfig.surplus_threshold)}/mo cushion requires {Number.isFinite(requiredIncome) ? fmtCurrency(requiredIncome) : 'more than $20M'}. Savings are held at your entered amounts; retirement readiness is not assessed.</p></details>
  </div>;
}
