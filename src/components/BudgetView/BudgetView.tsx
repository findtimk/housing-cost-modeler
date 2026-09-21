import { ArrowRightIcon, ArrowTrendingUpIcon, ChevronDownIcon, MinusIcon, PlusIcon } from '@heroicons/react/24/outline';
import { useAppContext } from '../../context/useAppContext.ts';
import { computeBudget } from '../../engine/planningEngine.ts';
import { computeScenario } from '../../engine/cashflowEngine.ts';
import { splitIncome } from '../../engine/incomeSplit.ts';
import { fmtCurrency, fmtRate, fmtPriceCeiling } from '../shared/formatters.ts';
import { FormattedNumberInput } from '../shared/FormattedNumberInput.tsx';
import { FamilyComparison, PlanContext } from '../FamilyComparison.tsx';
import { InputReviewCue } from '../shared/InputReviewCue.tsx';

export function BudgetView() {
  const { inputs, gridConfig, purchasePlan, updateInput, setCashDialogOpen, showBaseline, selectCell, setActiveView, focusInputs } = useAppContext();
  const budget = computeBudget(inputs, gridConfig.surplus_threshold, purchasePlan);
  const { result } = budget;
  const income = inputs.earner1_wages_annual + inputs.earner2_wages_annual;
  const raised = splitIncome(income + 10_000, inputs.earner1_wages_annual, inputs.earner2_wages_annual);
  const raiseBenefit = computeScenario({ ...inputs, earner1_wages_annual: raised[0], earner2_wages_annual: raised[1] }).surplus_monthly - result.surplus_monthly;
  const provisional = inputs.down_payment_pct < 0.2;
  const cashUnchecked = purchasePlan.cash_entered || purchasePlan.available_cash > 0 ? 'Upfront cash not included' : 'Upfront cash not entered';
  const prices = Array.from(new Set([Math.max(0, inputs.home_price - 100_000), inputs.home_price, inputs.home_price + 100_000]));
  return <div className="view-stack">
    <div className="view-heading"><div><h1>Your budget</h1><p>A home that leaves room for the life you want.</p></div><span className="quiet-label">Monthly planning estimate</span></div>
    <InputReviewCue />
    <section className="budget-hero card" aria-label="Budget result">
      <div className="budget-answer">
        <h2 className="result-label">Estimated home-price limit</h2>
        <div className="ceiling-value" data-testid="budget-ceiling">{fmtPriceCeiling(budget.ceiling)}</div>
        <p className="answer-caption">{budget.ceiling <= 0 ? 'Your budget inputs leave no room for a home purchase.' : Number.isFinite(budget.ceiling) ? `${provisional ? 'Before mortgage insurance' : 'Upper limit'} · rounded down to the nearest $1,000` : 'Your inputs include no price-dependent cost.'}</p>
        <div className="answer-rule" />
        <p className="answer-explanation">{budget.limitingFactor === 'cash'
          ? <>Your upfront cash sets this limit after closing, moving, and the reserves you want to keep.</>
          : <>Protects your living costs, savings, and <strong>{fmtCurrency(gridConfig.surplus_threshold)}/mo cushion.</strong></>}</p>
        <PlanContext compact />
        <div className="answer-foot"><span className={`status-dot ${purchasePlan.enabled ? '' : 'neutral'}`} />{purchasePlan.enabled ? 'Upfront cash included in this limit' : cashUnchecked}</div>
      </div>
      <div className="home-check">
        <label className="field-label"><span>Home price to test</span><FormattedNumberInput aria-label="Home price to test" value={inputs.home_price} onChange={v => updateInput('home_price', v)} prefix="$" /></label>
        <div className="price-adjust"><button aria-label="Decrease home price by $50,000" onClick={() => updateInput('home_price', Math.max(0, inputs.home_price - 50_000))}><MinusIcon />$50K</button><button aria-label="Increase home price by $50,000" onClick={() => updateInput('home_price', inputs.home_price + 50_000)}><PlusIcon />$50K</button></div>
        <div className="home-surplus"><span>Left each month</span><strong data-testid="baseline-surplus">{fmtCurrency(result.surplus_monthly)}</strong></div>
        <p className={`fit-status ${budget.monthlyFits ? 'fits' : 'short'}`}>{budget.monthlyFits ? `${fmtCurrency(Math.max(0, budget.monthlyGap))} above your cushion` : `${fmtCurrency(-budget.monthlyGap)} short of your cushion`}</p>
        {budget.cashFits === false && <p className="fit-status short">{fmtCurrency(-(budget.cashGap ?? 0))} more upfront cash needed</p>}
        <button className="button primary full" onClick={showBaseline}>View this home’s breakdown<ArrowRightIcon /></button>
      </div>
    </section>
    {provisional && <div className="notice">Mortgage insurance is not included below 20% down. The price limit and monthly surplus are provisional until that cost is accounted for.</div>}
    <section className="card priorities" aria-label="Monthly budget allocation">
      <div className="section-heading"><div><h2>How your monthly budget adds up</h2><p>Start with take-home, then protect your priorities.</p></div><div className="take-home"><strong>{fmtCurrency(budget.spendable)}</strong><span>/mo take-home</span></div></div>
      <div className="allocation-grid">
        <div><span className="allocation-marker living" /><span>− Living costs</span><strong>{fmtCurrency(inputs.living_expenses_monthly)}</strong><small>Everyday life & family</small></div>
        <div><span className="allocation-marker savings" /><span>− After-tax savings</span><strong>{fmtCurrency(inputs.after_tax_retirement_monthly)}</strong><small>Investing & other goals</small></div>
        <div><span className="allocation-marker cushion" /><span>− Monthly cushion</span><strong>{fmtCurrency(gridConfig.surplus_threshold)}</strong><small>Unallocated breathing room</small></div>
        <div className="allocation-housing"><span className="allocation-marker housing" /><span>= Available for housing</span><strong>{fmtCurrency(budget.allowance)}</strong><small>Mortgage, tax & home costs</small></div>
      </div>
      <div className="priorities-footer"><p className="footnote">Take-home is after estimated taxes, {fmtCurrency(inputs.pre_tax_retirement_monthly)}/mo pre-tax retirement, and other payroll deductions.</p><button className="text-button" onClick={() => focusInputs('Living costs & savings')}>Edit priorities<ArrowRightIcon /></button></div>
    </section>
    {purchasePlan.enabled ? <details className="card budget-disclosure upfront-cash-summary">
      <summary data-cash-entry><div><h2>Upfront cash</h2><p><span className={budget.cashFits ? 'fits' : 'short'}>{budget.cashFits ? `${fmtCurrency(budget.cashGap ?? 0)} beyond protected reserves` : `${fmtCurrency(-(budget.cashGap ?? 0))} more needed`}</span> at this home price</p></div><ChevronDownIcon /></summary>
      <div className="disclosure-body"><dl className="cash-check-grid"><div><dt>Down payment</dt><dd>{fmtCurrency(inputs.home_price * inputs.down_payment_pct)}</dd></div><div><dt>Closing & moving</dt><dd>{fmtCurrency(inputs.home_price * purchasePlan.closing_cost_pct + purchasePlan.setup_cost)}</dd></div><div><dt>Reserves to keep</dt><dd>{fmtCurrency(purchasePlan.retained_reserves)}</dd></div><div><dt>Total cash needed</dt><dd>{fmtCurrency(budget.cashRequired)}</dd></div></dl><div className="priorities-footer"><p className="footnote">{fmtCurrency(purchasePlan.available_cash)} available for a {fmtCurrency(inputs.home_price)} home.{purchasePlan.retained_reserves === 0 && ' No cash reserves are protected yet.'}</p><button className="text-button" onClick={() => setCashDialogOpen(true)}>Edit upfront cash<ArrowRightIcon /></button></div></div>
    </details> : <section className="card upfront-cash-prompt"><div><h2>Upfront cash</h2><p>Separate from monthly costs: down payment, closing, moving, and cash reserves.</p></div><button className="button small" data-cash-entry onClick={() => setCashDialogOpen(true)}>Check upfront costs<ArrowRightIcon /></button></section>}
    <FamilyComparison />
    <section className="price-comparison" aria-label="Nearby price comparison">
      <div className="section-heading"><div><h2>Compare home prices</h2><p>See what $100K changes, with the same budget inputs.</p></div><button className="text-button" onClick={() => setActiveView('grid')}>Explore income & price<ArrowRightIcon /></button></div>
      <div className="comparison-grid">{prices.map(price => {
        const option = computeBudget({ ...inputs, home_price: price }, gridConfig.surplus_threshold, purchasePlan);
        const current = price === inputs.home_price;
        return <button key={price} className={`comparison-card card ${current ? 'is-current' : ''}`} onClick={() => selectCell(income, price)} aria-label={`Compare ${fmtCurrency(price)} home`}>
          <div className="comparison-label">{current ? 'Price you’re testing' : price < inputs.home_price ? `${fmtCurrency(inputs.home_price - price)} less` : '$100K more'}<ArrowRightIcon /></div>
          <strong className="comparison-price">{fmtCurrency(price)}</strong>
          <dl><div><dt>Housing / mo</dt><dd>{fmtCurrency(option.result.housing.housing_total_monthly)}</dd></div><div><dt>Left each month</dt><dd>{fmtCurrency(option.result.surplus_monthly)}</dd></div><div><dt>Down payment</dt><dd>{fmtCurrency(price * inputs.down_payment_pct)}</dd></div></dl>
          <span className={`fit-status ${option.monthlyFits ? 'fits' : 'short'}`}>{option.monthlyFits ? 'Monthly cushion preserved' : `${fmtCurrency(-option.monthlyGap)}/mo below cushion`}</span>
          {option.cashFits === false && <span className="fit-status short">Upfront cash falls short</span>}
        </button>;
      })}</div>
      <div className="insight-row"><ArrowTrendingUpIcon /><p>Another <strong>$100K of home</strong> uses <strong>{fmtCurrency(budget.costPer100K)}/mo</strong> and {fmtCurrency(100_000 * inputs.down_payment_pct)} more down. Another <strong>$10K in annual wages</strong> adds about <strong>{fmtCurrency(raiseBenefit)}/mo</strong> after modeled taxes.</p></div>
    </section>
    <details className="estimate-details"><summary>About this estimate<ChevronDownIcon /></summary><p>{inputs.down_payment_pct * 100}% down · {fmtRate(inputs.apr)} mortgage rate · {inputs.term_years} years · {inputs.state} taxes. Standard deduction and annual wages spread evenly across months. Insurance and maintenance scale with home price. Savings are amounts you enter; retirement readiness is not assessed. {purchasePlan.enabled ? 'Upfront costs use your entered estimates.' : 'Available cash is not included in this price limit.'}</p></details>
  </div>;
}
