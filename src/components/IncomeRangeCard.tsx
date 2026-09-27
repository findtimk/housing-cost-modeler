import { useState } from 'react';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { useAppContext } from '../context/useAppContext.ts';
import { computeIncomeRange, INCOME_RANGE_FIELDS, monthlyCashStatus } from '../engine/incomeRange.ts';
import { fmtCurrency } from './shared/formatters.ts';
import { IncomeRangeDialog } from './IncomeRangeDialog.tsx';

const headlines = {
  range: 'Cushion holds across your income range',
  dependable: 'Cushion holds on dependable income',
  expected: 'Cushion depends on expected income',
  short: 'Below your cushion at expected income',
};
export function IncomeRangeCard({ homePrice, compact = false }: { homePrice?: number; compact?: boolean }) {
  const { inputs, gridConfig, purchasePlan, incomeRange, setIncomeRange } = useAppContext();
  const [editing, setEditing] = useState(false);
  const price = homePrice ?? inputs.home_price;
  const result = computeIncomeRange({ ...inputs, home_price: price }, incomeRange, gridConfig.surplus_threshold, purchasePlan);
  const hasRange = INCOME_RANGE_FIELDS.some(key => incomeRange[key] !== null);
  const expectedIncome = inputs.earner1_wages_annual + inputs.earner2_wages_annual;
  const incomeText = (income: number) => Number.isFinite(income) ? `${fmtCurrency(income)}/yr` : 'Above $20M/yr';
  const heading = result.status ? headlines[result.status] : hasRange ? 'Review your income range' : 'If income changes';
  const lower = result.cases ? monthlyCashStatus(result.cases[0].budget.result.surplus_monthly, gridConfig.surplus_threshold) : null;
  const summary = lower === null ? hasRange ? 'Saved wages need review' : 'Test dependable wages and a lower-income year' : `${fmtCurrency(Math.abs(lower.amount))}/mo ${lower.state === 'deficit' ? 'short' : 'left'} in your lower-income year`;
  const content = <>
    <div className="section-heading"><div>{!compact && <h2>{heading}</h2>}<p>{compact ? `${fmtCurrency(price)} home · ${fmtCurrency(expectedIncome)} expected income` : result.cases ? 'At the home price you’re testing.' : summary}</p></div><button className="button small" onClick={() => setEditing(true)}>{hasRange ? 'Edit income range' : 'Set income range'}</button></div>
    {hasRange && !result.cases && <p className="notice">Expected wages have changed. Review your range; your saved amounts are kept.</p>}
    {result.cases && <div className="income-cases">{result.cases.map(scenario => {
      const cash = monthlyCashStatus(scenario.budget.result.surplus_monthly, gridConfig.surplus_threshold);
      return <div key={scenario.key} className={`income-case income-case-${scenario.key}`}>
        <h3>{scenario.label}</h3><p>{fmtCurrency(scenario.income)}/year</p>
        <strong className={cash.state === 'deficit' ? 'short' : ''}>{fmtCurrency(Math.abs(cash.amount))}<small>/mo {cash.state === 'deficit' ? 'short' : 'left'}</small></strong>
        <span>{cash.gap === 0 ? 'Meets your cushion' : `${fmtCurrency(Math.abs(cash.gap))} ${cash.gap < 0 ? 'below' : 'above'} cushion`}</span>
      </div>;
    })}</div>}
    {!compact && <details className="income-range-notes"><summary>Income thresholds & assumptions<ChevronDownIcon /></summary>
      <div className="income-thresholds"><div><span>Income for your {fmtCurrency(gridConfig.surplus_threshold)}/mo cushion</span><strong>{incomeText(result.cushionIncome)}</strong></div><div><span>Income for $0 left each month</span><strong>{incomeText(result.breakEvenIncome)}</strong></div></div>
      <p className="footnote">Thresholds use your expected earner proportions and round up to $1,000. Scenarios use each earner’s entered wages. Spending and savings stay fixed. Annual pay is spread across 12 months; payment timing is not modeled. Upfront cash is checked separately.</p>
    </details>}
    {compact && result.cases && <p className="footnote range-footnote">Uses your saved per-earner wages, with the same spending and savings at this home price.</p>}
  </>;
  return <>
    {compact ? <details className="card budget-disclosure income-range-disclosure"><summary><div><h2>Your income range</h2><p>{summary}</p></div><ChevronDownIcon /></summary><div className="disclosure-body">{content}</div></details>
      : <section className="card income-range-card" aria-label="Income resilience">{content}</section>}
    {editing && <IncomeRangeDialog range={incomeRange} inputs={inputs} onApply={setIncomeRange} onClose={() => setEditing(false)} />}
  </>;
}
