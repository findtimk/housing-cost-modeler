import { ArrowTrendingDownIcon, ChartBarIcon } from '@heroicons/react/24/outline';
import type { FlexResult, FlexPlan } from '../engine/flexibility.ts';
import { fmtCurrency, fmtGap, fmtPriceCeiling } from './shared/formatters.ts';

interface Props {
  result: FlexResult;
  plan: FlexPlan;
  cushion: number;
}

function priceLimit(amount: number) {
  return Number.isFinite(amount) ? fmtPriceCeiling(amount) : 'No limit modeled';
}

function monthlyCash(amount: number) {
  if (Math.abs(amount) < .005) return '$0';
  return (amount < 0 ? '−' : '+') + fmtGap(amount);
}

function jobSummary({ job, needed, available, margin }: FlexResult) {
  if (job.monthlyFits) return {
    title: 'No cuts needed', note: (job.monthlyGap < .005 ? 'Right at your cushion' : fmtGap(job.monthlyGap) + ' above your cushion') + ' with your usual spending and savings.',
    ratio: 0,
  };
  const ratio = available > .005 ? Math.min(1, needed / available) : 0;
  if (margin < -.005) return {
    title: fmtGap(margin) + '/mo short of your cushion',
    note: available > .005 ? 'Your minimums free up ' + fmtGap(available) + ' of the ' + fmtGap(needed) + '/mo needed.'
      : 'Usual spending and savings are protected. Lower a minimum to test a tradeoff.',
    ratio,
  };
  return {
    title: fmtGap(needed) + ' of ' + fmtGap(available) + '/mo needed',
    note: margin < .005 ? 'All chosen adjustments are needed to keep your cushion.'
      : 'You have ' + fmtGap(margin) + '/mo more than your cushion if you make all chosen cuts.',
    ratio,
  };
}

export function Results({ result, plan, cushion }: Props) {
  const { usual, job, adjusted, ceiling, adjustedSalaryNeeded, jobSalaryNeeded } = result;
  const price = usual.result.inputs.home_price;
  const currentWage = usual.result.inputs[`earner${plan.earner}_wages_annual`];
  const summary = jobSummary(result);
  const constrained = !usual.monthlyFits || !adjusted.monthlyFits;
  const gap = Math.floor(ceiling / 1000) * 1000 - price;
  const salary = (value: number) => Number.isFinite(value) ? fmtCurrency(value) : 'Over $20M';
  const rows = [
    { title: 'Usual pay', budget: usual, context: 'Current lifestyle' },
    { title: 'New job', budget: job, context: 'No changes' },
    { title: 'New job, adjusted', budget: adjusted, context: 'All chosen cuts' },
  ];
  return <div className="findings">
    <section className="sheet outcome" aria-label="Budget for both incomes">
      <div className="hero">
        <div className="hero-figure">
          <h2>Price limit across both incomes</h2>
          <div className="limit" data-testid="budget-ceiling">{priceLimit(ceiling)}</div>
          <p className="basis">{result.available > .005 ? 'Usual budget now, all chosen cuts at new pay.' : 'Usual budget at both pay levels.'}</p>
          <p>{!Number.isFinite(ceiling) ? 'No price-dependent costs entered.'
            : ceiling <= 0 ? 'No room for a purchase with these inputs.'
            : gap === 0 ? 'This home is at the estimated limit.'
            : !constrained && gap < 0 ? 'This home fits before rounding.'
            : 'This home is ' + fmtCurrency(Math.abs(gap)) + (gap > 0 ? ' below the limit.' : ' above the limit.')}</p>
        </div>
      </div>
      <div className="flex-status" aria-live="polite" aria-atomic="true">
        <div className="eyebrow">Adjustments after a job change</div>
        <div className="line">
          <h3 className={!adjusted.monthlyFits ? 'short' : ''}>{summary.title}</h3>
          {result.available > .005 && <span className="use-label">{Math.round(summary.ratio * 100)}% used</span>}
        </div>
        {result.available > .005 && <div className="gauge" aria-hidden="true"><span className={adjusted.monthlyFits ? '' : 'insufficient'} style={{ width: summary.ratio * 100 + '%' }} /></div>}
        <p className="helper">{summary.note}</p>
        {!usual.monthlyFits && <p className="note-warning">At your usual pay, this home falls {fmtGap(usual.monthlyGap)}/mo short of your cushion.</p>}
      </div>
    </section>
    <section className="sheet comparison" aria-label="Scenario comparison">
      <h2><ChartBarIcon />Compare scenarios</h2>
      <p className="helper">Money left at this price compared with your {fmtCurrency(cushion)}/mo cushion.</p>
      <table>
        <thead><tr><th scope="col">Scenario</th><th scope="col">Left / mo</th><th scope="col">Price limit</th></tr></thead>
        <tbody>{rows.map(({ title, budget, context }) => {
          const left = budget.result.surplus_monthly;
          const state = left < -.005 ? 'short' : budget.monthlyFits ? 'fits' : 'tight';
          return <tr key={title}>
            <th scope="row">{title}<small>{context}</small></th>
            <td className={state}>{monthlyCash(left)}<small>{Math.abs(budget.monthlyGap) < .005 ? 'At cushion' : fmtGap(budget.monthlyGap) + (budget.monthlyFits ? ' above' : ' below')}</small></td>
            <td>{priceLimit(budget.monthlyCeiling)}</td>
          </tr>;
        })}</tbody>
      </table>
      <div className="salary-insight">
        <h3><ArrowTrendingDownIcon />{currentWage === adjustedSalaryNeeded ? 'At the estimated pay threshold' : currentWage > adjustedSalaryNeeded
          ? 'Up to ' + fmtCurrency(currentWage - adjustedSalaryNeeded) + ' less in annual pay'
          : Number.isFinite(adjustedSalaryNeeded) ? fmtCurrency(adjustedSalaryNeeded - currentWage) + ' more in annual pay needed' : 'Salary beyond the modeled range'}</h3>
        <p>At this price, earner {plan.earner} needs <b>{salary(jobSalaryNeeded)}</b> with no cuts{result.available > .005 && <> or <b>{salary(adjustedSalaryNeeded)}</b> with your minimums</>}.</p>
      </div>
    </section>
  </div>;
}

export function MobileResult({ result }: Pick<Props,'result'>) {
  return <div className="mobile-result">
    <span>Limit for both incomes <b>{priceLimit(result.ceiling)}</b></span>
    <span>Adjusted vs. cushion <b className={result.adjusted.monthlyFits ? 'fits' : 'short'}>{monthlyCash(result.margin)}/mo</b></span>
  </div>;
}
