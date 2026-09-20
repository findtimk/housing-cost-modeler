import { ArrowRightIcon, ArrowTrendingUpIcon, ShieldCheckIcon, MinusIcon, PlusIcon } from '@heroicons/react/24/outline';
import { useAppContext } from '../../context/useAppContext.ts';
import { computeBudget } from '../../engine/planningEngine.ts';
import { computeScenario } from '../../engine/cashflowEngine.ts';
import { splitIncome } from '../../engine/incomeSplit.ts';
import { fmtCurrency, fmtRate } from '../shared/formatters.ts';
import { FormattedNumberInput } from '../shared/FormattedNumberInput.tsx';

function ceilingLabel(value: number) {
  return Number.isFinite(value) ? fmtCurrency(Math.floor(Math.max(0, value) / 1000) * 1000) : 'No modeled limit';
}
export function BudgetView() {
  const { inputs, gridConfig, purchasePlan, updateInput, setPurchasePlan, showBaseline, selectCell, setActiveView, focusInputs } = useAppContext();
  const budget = computeBudget(inputs, gridConfig.surplus_threshold, purchasePlan);
  const { result } = budget;
  const income = inputs.earner1_wages_annual + inputs.earner2_wages_annual;
  const raised = splitIncome(income + 10_000, inputs.earner1_wages_annual, inputs.earner2_wages_annual);
  const raiseBenefit = computeScenario({ ...inputs, earner1_wages_annual: raised[0], earner2_wages_annual: raised[1] }).surplus_monthly - result.surplus_monthly;
  const provisional = inputs.down_payment_pct < 0.2;
  const prices = Array.from(new Set([Math.max(0, inputs.home_price - 100_000), inputs.home_price, inputs.home_price + 100_000]));
  return <div className="view-stack">
    <div className="view-heading"><div><p className="eyebrow">The home within your life</p><h1>Your budget</h1><p>Protect your priorities. See what fits around them.</p></div><span className="quiet-label">Monthly planning estimate</span></div>
    <section className="budget-hero card" aria-label="Budget result">
      <div className="budget-answer">
        <div className="eyebrow"><ShieldCheckIcon />{provisional ? 'Price limit before mortgage insurance' : 'Home price within your plan'}</div>
        <div className="ceiling-value" data-testid="budget-ceiling">{ceilingLabel(budget.ceiling)}</div>
        <p className="answer-caption">{budget.ceiling <= 0 ? 'Your entered commitments leave no room for a home purchase.' : Number.isFinite(budget.ceiling) ? 'Estimated upper limit, rounded down to the nearest $1,000.' : 'Your assumptions include no price-dependent cost.'}</p>
        <div className="answer-rule" />
        <p className="answer-explanation">{budget.limitingFactor === 'cash'
          ? <>Available purchase cash sets this limit after closing, setup, and the reserves you want to keep.</>
          : <>Keeps {fmtCurrency(inputs.living_expenses_monthly)}/mo for life, your entered savings, and a <strong>{fmtCurrency(gridConfig.surplus_threshold)}/mo cushion.</strong></>}</p>
        <div className="answer-foot"><span className="status-dot" />{purchasePlan.enabled ? 'Cash constraint included in price limit' : 'Purchase cash not assessed'}{!purchasePlan.enabled && <button className="text-button" onClick={() => { setPurchasePlan({ ...purchasePlan, enabled: true }); focusInputs('Purchase cash'); }}>Add cash check</button>}</div>
      </div>
      <div className="home-check">
        <label className="field-label"><span>Home price to explore</span><FormattedNumberInput aria-label="Home price to explore" value={inputs.home_price} onChange={v => updateInput('home_price', v)} prefix="$" /></label>
        <div className="price-adjust"><button aria-label="Decrease home price by $50,000" onClick={() => updateInput('home_price', Math.max(0, inputs.home_price - 50_000))}><MinusIcon />$50K</button><button aria-label="Increase home price by $50,000" onClick={() => updateInput('home_price', inputs.home_price + 50_000)}><PlusIcon />$50K</button></div>
        <div className="home-surplus"><span>Money left each month</span><strong data-testid="baseline-surplus">{fmtCurrency(result.surplus_monthly)}</strong></div>
        <p className={`fit-status ${budget.monthlyFits ? 'fits' : 'short'}`}>{budget.monthlyFits ? `${fmtCurrency(Math.max(0, budget.monthlyGap))} above your cushion` : `${fmtCurrency(-budget.monthlyGap)} short of your cushion`}</p>
        {budget.cashFits === false && <p className="fit-status short">{fmtCurrency(-(budget.cashGap ?? 0))} more purchase cash needed</p>}
        <button className="button primary full" onClick={showBaseline}>View this home’s breakdown<ArrowRightIcon /></button>
      </div>
    </section>
    {provisional && <div className="notice">Mortgage insurance is not included below 20% down. The price limit and monthly surplus are provisional until that cost is accounted for.</div>}
    <section className="card priorities" aria-label="Protected monthly budget">
      <div className="section-heading"><div><h2>Your monthly priorities</h2><p>Take-home after estimated taxes, retirement, and other payroll deductions.</p></div><div className="take-home"><strong>{fmtCurrency(budget.spendable)}</strong><span>/mo take-home</span></div></div>
      <div className="allocation-grid">
        <div><span className="allocation-marker living" /><span>Living expenses</span><strong>{fmtCurrency(inputs.living_expenses_monthly)}</strong><small>Everyday life & family</small></div>
        <div><span className="allocation-marker savings" /><span>After-tax savings</span><strong>{fmtCurrency(inputs.after_tax_retirement_monthly)}</strong><small>Investing & other goals</small></div>
        <div><span className="allocation-marker cushion" /><span>Monthly cushion</span><strong>{fmtCurrency(gridConfig.surplus_threshold)}</strong><small>Unallocated breathing room</small></div>
        <div className="allocation-housing"><span className="allocation-marker housing" /><span>Available for housing</span><strong>{fmtCurrency(budget.allowance)}</strong><small>Including maintenance & HOA</small></div>
      </div>
      <p className="footnote">{fmtCurrency(inputs.pre_tax_retirement_monthly)}/mo pre-tax retirement is already protected before take-home. Savings amounts are commitments you enter; retirement readiness is not assessed.</p>
    </section>
    <section aria-label="Nearby price comparison">
      <div className="section-heading"><div><h2>A little less home. A little more room.</h2><p>Same income and goals, three nearby prices.</p></div><button className="text-button" onClick={() => setActiveView('grid')}>Explore income & price<ArrowRightIcon /></button></div>
      <div className="comparison-grid">{prices.map(price => {
        const option = computeBudget({ ...inputs, home_price: price }, gridConfig.surplus_threshold, purchasePlan);
        const current = price === inputs.home_price;
        return <button key={price} className={`comparison-card card ${current ? 'is-current' : ''}`} onClick={() => selectCell(income, price)} aria-label={`Compare ${fmtCurrency(price)} home`}>
          <div className="comparison-label">{current ? 'Your current home price' : price < inputs.home_price ? `${fmtCurrency(inputs.home_price - price)} less` : '$100K more'}<ArrowRightIcon /></div>
          <strong className="comparison-price">{fmtCurrency(price)}</strong>
          <dl><div><dt>Housing / mo</dt><dd>{fmtCurrency(option.result.housing.housing_total_monthly)}</dd></div><div><dt>Left over / mo</dt><dd>{fmtCurrency(option.result.surplus_monthly)}</dd></div><div><dt>Down payment</dt><dd>{fmtCurrency(price * inputs.down_payment_pct)}</dd></div></dl>
          <span className={`fit-status ${option.monthlyFits ? 'fits' : 'short'}`}>{option.monthlyFits ? 'Monthly cushion preserved' : `${fmtCurrency(-option.monthlyGap)}/mo below cushion`}</span>
          {option.cashFits === false && <span className="fit-status short">Purchase cash falls short</span>}
        </button>;
      })}</div>
    </section>
    <div className="insight-row card"><ArrowTrendingUpIcon /><p><strong>Make the tradeoff tangible.</strong> Another $100K of home uses {fmtCurrency(budget.costPer100K)}/mo and {fmtCurrency(100_000 * inputs.down_payment_pct)} more down. Another $10K of annual wages adds about {fmtCurrency(raiseBenefit)}/mo after modeled taxes, at your current earner split.</p></div>
    {purchasePlan.enabled && <section className="card priorities" aria-label="Purchase cash result">
      <div className="section-heading"><div><h2>Cash for the purchase</h2><p>At your {fmtCurrency(inputs.home_price)} home price.</p></div><span className={`status-pill ${budget.cashFits ? 'fits' : 'short'}`}>{budget.cashFits ? 'Cash plan fits' : 'More cash needed'}</span></div>
      <dl className="cash-check-grid"><div><dt>Down payment</dt><dd>{fmtCurrency(inputs.home_price * inputs.down_payment_pct)}</dd></div><div><dt>Closing & setup</dt><dd>{fmtCurrency(inputs.home_price * purchasePlan.closing_cost_pct + purchasePlan.setup_cost)}</dd></div><div><dt>Reserves to keep</dt><dd>{fmtCurrency(purchasePlan.retained_reserves)}</dd></div><div><dt>Total cash required</dt><dd>{fmtCurrency(budget.cashRequired)}</dd></div></dl>
      <p className="footnote">Available: {fmtCurrency(purchasePlan.available_cash)}. {budget.cashFits ? `${fmtCurrency(budget.cashGap ?? 0)} remains beyond your protected reserves.` : `Short by ${fmtCurrency(-(budget.cashGap ?? 0))}.`} {purchasePlan.retained_reserves === 0 && 'No cash reserves are protected yet.'} Edit Purchase cash in your assumptions.</p>
    </section>}
    <div className="assumption-note"><h3>What this estimate assumes</h3><p>{inputs.down_payment_pct * 100}% down · {fmtRate(inputs.apr)} mortgage rate · {inputs.term_years} years · {inputs.state} taxes. Standard deduction and annual wages spread evenly across months. Insurance and maintenance scale with home price. {purchasePlan.enabled ? 'Closing and setup costs use your cash-plan estimates.' : 'Closing costs, setup, and retained reserves are not checked yet.'}</p></div>
  </div>;
}
