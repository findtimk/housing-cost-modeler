import { ArrowTrendingDownIcon, ChartBarIcon, ChevronDownIcon } from '@heroicons/react/24/outline';
import type { Earner, FlexResult, FlexPlan } from '../engine/flexibility.ts';
import { activePlanLabel } from '../engine/familyPlanning.ts';
import { fmtCurrency, fmtGap, fmtPriceCeiling, fmtRate } from './shared/formatters.ts';

interface Props {
  result: FlexResult;
  plan: FlexPlan;
  cushion: number;
}

function priceLimit(amount: number) {
  if (amount <= 0) return 'None';
  if (amount < 1000) return 'Under $1,000';
  return Number.isFinite(amount) ? fmtPriceCeiling(amount) : 'No limit modeled';
}

function signedAmount(amount: number) {
  if (Math.abs(amount) < .005) return '$0';
  return (amount < 0 ? '−' : '+') + fmtGap(amount);
}

function relative(gap: number) {
  if (Math.abs(gap) < .005) return 'At target';
  return fmtGap(gap) + (gap > 0 ? ' above' : ' below');
}

function IncomeRoom({ result, plan }: Pick<Props, 'result' | 'plan'>) {
  const { adjustedSalaryNeeded: needed, adjusted } = result;
  const price = fmtCurrency(adjusted.result.inputs.home_price);
  const options = ([1, 2] as const).map(i => {
    const partner: Earner = i === 1 ? 2 : 1;
    return { i, partner, change: plan.pay[i] - needed[i], total: plan.pay[partner] + needed[i] };
  });
  const [a, b] = options;
  const best = a.change >= b.change ? a : b;
  const who = a.change === b.change ? 'Either earner' : 'Earner ' + best.i;
  const fits = adjusted.monthlyFits;
  const amount = Number.isFinite(best.change) ? fmtCurrency(Math.abs(best.change)) : null;
  return <div className="income-room">
    <h2><ArrowTrendingDownIcon />{fits ? 'How much could pay fall?' : 'How much more pay would you need?'}</h2>
    <p>{!amount ? 'No single salary in the modeled range reaches your cushion.'
      : fits && best.change <= 0 ? 'There’s no room for a pay cut at the modeled salary steps.'
      : <>{who} {fits ? 'could earn ' : 'would need '}<strong>{amount} {fits ? 'less' : 'more'} per year</strong> if the other salary stays fixed.</>}</p>
    {amount && best.change !== 0 && <p className="income-path">Household income would go from {fmtCurrency(adjusted.result.tax.wages_annual)} to about {fmtCurrency(best.total)}/yr.</p>}
    <details>
      <summary>See each earner at {price}<ChevronDownIcon /></summary>
      <p>These are separate ways to keep your cushion at this home price. Change only one salary at a time.</p>
      {options.map(({ i, partner }) => <p key={i}>If Earner {partner} earns {fmtCurrency(plan.pay[partner])}/yr, <b>Earner {i} {needed[i] === 0 ? 'can earn $0' : Number.isFinite(needed[i]) ? 'needs about ' + fmtCurrency(needed[i]) + '/yr' : 'cannot reach the target within $20M/yr'}</b>.</p>)}
    </details>
  </div>;
}

export function Results({ result, plan, cushion }: Props) {
  const { usual, job, adjusted, margin, comparisons, changesCount, available } = result;
  const inputs = usual.result.inputs;
  const price = fmtCurrency(inputs.home_price);
  const left = adjusted.result.surplus_monthly;
  const limit = Math.floor(adjusted.monthlyCeiling / 1000) * 1000;
  const hasChanges = changesCount > 0;
  const single = comparisons.length === 1;
  const label = activePlanLabel(inputs);
  return <div className="findings">
    <section className="sheet outcome" aria-label="Monthly result">
      <div className={adjusted.monthlyFits ? 'hero' : 'hero below-target'} aria-live="polite" aria-atomic="true">
        <h2>At {price} · {label}</h2>
        <div className="limit">{fmtGap(left)} <span>{left < -.005 ? 'short' : 'left'} / month</span></div>
        <p className="cushion-result">{Math.abs(margin) < .005 ? 'Right at' : relative(margin)} your {fmtCurrency(cushion)} cushion</p>
        <p className="basis">{fmtCurrency(adjusted.result.tax.wages_annual)}/yr · {hasChanges ? 'With your changes' : 'Usual spending & savings'}</p>
      </div>
      <div className="monthly-math">
        <div><span>{adjusted.spendable < 0 ? 'After deductions' : 'Take-home pay'}</span><strong>{fmtCurrency(adjusted.spendable)}</strong></div>
        <div><span>Living costs</span><strong>{fmtCurrency(adjusted.result.living_expenses_monthly)}</strong></div>
        <div><span>After-tax savings</span><strong>{fmtCurrency(adjusted.result.after_tax_retirement_monthly)}</strong></div>
        <div><span>Housing</span><strong>{fmtCurrency(adjusted.result.housing.housing_total_monthly)}</strong></div>
      </div>
      <div className="impact-note">
        {hasChanges ? <>Your changes {Math.abs(available) < .005 ? 'balance out' : <>leave you <b>{fmtGap(available)}/mo {available > 0 ? 'more' : 'less'}</b></>} compared with keeping your usual spending and savings.</>
          : adjusted.monthlyFits ? 'You can keep your usual spending and savings at this income.' : <>You’d need to free up <b>{fmtGap(margin)}/mo</b> to reach your cushion.</>}
        {hasChanges && !adjusted.monthlyFits && <> You need {fmtGap(margin)}/mo more to reach your cushion.</>}
        {hasChanges && job.monthlyFits && available > .005 && ' You already meet your target without cuts.'}
        {adjusted.spendable < 0 && <p className="note-warning">Your planned pre-tax contributions and deductions exceed pay after taxes. Review them for this income.</p>}
      </div>
    </section>
    <section className="sheet flexibility">
      <IncomeRoom result={result} plan={plan} />
      <div className="line price-room">
        <div>Home price limit <small>At this income and spending level</small></div>
        <strong data-testid="budget-ceiling">{priceLimit(adjusted.monthlyCeiling)}</strong>
      </div>
      <small>{!Number.isFinite(limit) ? 'The current settings add no monthly cost as home prices rise.'
        : adjusted.monthlyCeiling <= 0 ? 'There’s no room for additional housing costs while keeping your cushion.'
        : <>To keep {fmtCurrency(cushion)}/mo left over{limit > 0 ? <> at that price, you’d put {fmtCurrency(limit * inputs.down_payment_pct)} down ({fmtRate(inputs.down_payment_pct)})</> : ', the home would need to cost under $1,000'}.</>}</small>
    </section>
    {!single && <section className="sheet comparison" aria-label="Scenario comparison">
      <h2><ChartBarIcon />Compare at {price}</h2>
      <p className="helper">Each price limit keeps your {fmtCurrency(cushion)} monthly cushion.</p>
      <table>
        <thead><tr><th scope="col">Budget</th><th scope="col">Left / mo</th><th scope="col">Price limit</th></tr></thead>
        <tbody>{comparisons.map(({ title, budget }) => {
          const surplus = budget.result.surplus_monthly;
          const state = surplus < -.005 ? 'short' : budget.monthlyFits ? 'fits' : 'tight';
          return <tr key={title}>
            <th scope="row">{title}<small>{fmtCurrency(budget.result.tax.wages_annual)}/yr</small></th>
            <td className={state}>{signedAmount(surplus)}<small>{relative(budget.monthlyGap)}</small></td>
            <td>{priceLimit(budget.monthlyCeiling)}</td>
          </tr>;
        })}</tbody>
      </table>
      {!usual.monthlyFits && adjusted.monthlyFits && <p className="note-warning">Your usual budget falls {fmtGap(usual.monthlyGap)}/mo short of your cushion at {price}.</p>}
    </section>}
  </div>;
}

export function MobileResult({ result }: Pick<Props,'result'>) {
  return <div className="mobile-result">
    <span>Money left / mo <b>{signedAmount(result.adjusted.result.surplus_monthly)}</b></span>
    <span>Vs. monthly cushion <b className={result.adjusted.monthlyFits ? 'fits' : 'short'}>{signedAmount(result.margin)}</b></span>
  </div>;
}
