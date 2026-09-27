import { useMemo, useState } from 'react';
import { useAppContext } from '../../context/useAppContext.ts';
import { computeGrid } from '../../engine/gridEngine.ts';
import { computeBudget, gridAroundBaseline } from '../../engine/planningEngine.ts';
import { computeBreakEvenIncome } from '../../engine/cashflowEngine.ts';
import { cashScale, cashTint, inputsAtIncome } from '../../engine/exploreEngine.ts';
import { fmtCompactCurrency, fmtCurrency, fmtPercent, fmtSignedCurrency } from '../shared/formatters.ts';
import { GridConfigModal } from './GridConfigModal.tsx';
import { AdjustmentsHorizontalIcon, ArrowRightIcon, ChevronDownIcon, ViewfinderCircleIcon } from '@heroicons/react/24/outline';
import { PlanContext } from '../FamilyComparison.tsx';
import { InputReviewCue } from '../shared/InputReviewCue.tsx';
import { IncomeRangeCard } from '../IncomeRangeCard.tsx';
import { monthlyCashStatus } from '../../engine/incomeRange.ts';
import { IncomeCurve } from './IncomeCurve.tsx';
import { FormattedNumberInput } from '../shared/FormattedNumberInput.tsx';
import { useBreakpoint } from '../../hooks/useBreakpoint.ts';

type Metric = 'surplus' | 'pitia' | 'all_in';
export function GridView() {
  const { inputs, gridConfig, purchasePlan, selectedCell, selectCell, setGridConfig, toggleGridConfig,
    setExploreSelection: setChoice, exploreView: viewChoice, setExploreView: setViewChoice } = useAppContext();
  const breakpoint = useBreakpoint();
  const view = viewChoice ?? (breakpoint === 'mobile' ? 'curve' : 'matrix');
  const [metric, setMetric] = useState<Metric>('surplus');
  const choice = selectedCell?.origin === 'grid' ? selectedCell : null;
  const income = inputs.earner1_wages_annual + inputs.earner2_wages_annual;
  const selected = choice ?? { income, price: inputs.home_price };
  const grid = useMemo(() => computeGrid(inputs, gridConfig), [inputs, gridConfig]);
  const scale = useMemo(() => cashScale(grid.cells.flat().map(cell => cell.surplus_monthly)), [grid]);
  const target = gridConfig.surplus_threshold;
  const selectedInputs = inputsAtIncome(inputs, selected.income, selected.price);
  const budget = computeBudget(selectedInputs, target, purchasePlan);
  const cash = monthlyCashStatus(budget.result.surplus_monthly, target);
  const cushionIncome = computeBreakEvenIncome(inputs, budget.result.housing.housing_total_monthly, target);
  const breakEvenIncome = computeBreakEvenIncome(inputs, budget.result.housing.housing_total_monthly);
  const current = selected.income === income && selected.price === inputs.home_price;
  const selectedRow = grid.incomes.indexOf(selected.income), selectedCol = grid.prices.indexOf(selected.price);
  const cellVisible = selectedRow >= 0 && selectedCol >= 0;
  const matrixMetric = view === 'matrix' ? metric : 'surplus';
  const zeroPosition = scale.max === scale.min ? 50 : -scale.min / (scale.max - scale.min) * 100;
  const incomeText = (amount: number) => Number.isFinite(amount) ? `${fmtCurrency(amount)}/yr` : 'Above $20M/yr';
  return <div className="view-stack explore-view">
    <div className="view-heading explore-heading"><h1>Explore</h1><div className="explore-switch" role="group" aria-label="Explore view">
      <button aria-pressed={view === 'matrix'} onClick={() => setViewChoice('matrix')}>Price × income</button>
      <button aria-pressed={view === 'curve'} onClick={() => setViewChoice('curve')}>One home</button>
    </div></div>
    <InputReviewCue compact />
    <section className="card grid-card explore-chart" aria-label="Income and home price comparison">
      <div className="explore-chart-heading"><div><h2>{matrixMetric === 'surplus' ? 'Money left each month' : matrixMetric === 'pitia' ? 'Mortgage, tax, insurance & HOA / income' : 'All ownership costs / income'}</h2>
        <p>{matrixMetric === 'surplus' ? 'After tax, spending & savings' : 'Share of gross income'} · Cushion <strong>{fmtCurrency(target)}/mo</strong></p></div>
        <div className="explore-actions"><button className="button small" onClick={() => { setChoice(null); setGridConfig(gridAroundBaseline(inputs, target)); }}><ViewfinderCircleIcon />Your inputs</button><button className="button small" onClick={toggleGridConfig}><AdjustmentsHorizontalIcon />Range</button></div>
      </div>
      {view === 'matrix' ? <>
        <div className="grid-scroll" tabIndex={0} aria-label="Scrollable comparison table">
          <table className="affordability-grid"><caption className="sr-only">Monthly money left by annual household income and home price. Select a cell for details below. Arrow keys move between cells.</caption>
            <thead><tr><th scope="col" className="axis-label">Income<span>Price →</span></th>{grid.prices.map(price => <th key={price} scope="col" title={fmtCurrency(price)}>{gridConfig.price_step >= 1000 ? fmtCompactCurrency(price) : fmtCurrency(price)}</th>)}</tr></thead>
            <tbody>{grid.incomes.map((rowIncome, i) => <tr key={rowIncome}><th scope="row" className={rowIncome === income ? 'baseline-axis' : ''}>{gridConfig.income_step >= 1000 ? fmtCompactCurrency(rowIncome) : fmtCurrency(rowIncome)}</th>{grid.cells[i].map((cell, j) => {
              const baseline = cell.income === income && cell.price === inputs.home_price;
              const active = cell.income === selected.income && cell.price === selected.price;
              const value = metric === 'surplus' ? fmtSignedCurrency(cell.surplus_monthly) : cell.income <= 0 ? '—' : fmtPercent(metric === 'pitia' ? cell.pitia_ratio : cell.all_in_ratio);
              const gap = monthlyCashStatus(cell.surplus_monthly, target).gap;
              const description = `${fmtCurrency(cell.income)} income, ${fmtCurrency(cell.price)} home: ${fmtCurrency(cell.surplus_monthly)} left monthly; ${fmtCurrency(Math.abs(gap))} ${gap < 0 ? 'below' : 'above'} cushion${baseline ? '; your inputs' : ''}`;
              return <td key={cell.price} style={{ background: metric === 'surplus' ? cashTint(cell.surplus_monthly, scale.magnitude) : '#f2f5f6' }}><button
                data-row={i} data-col={j} tabIndex={cellVisible ? active ? 0 : -1 : i === 0 && j === 0 ? 0 : -1}
                className={baseline ? 'baseline-cell' : undefined} aria-pressed={active} aria-label={`${description}${metric !== 'surplus' ? `; ${value} of gross income` : ''}`}
                onFocus={() => setChoice({ income: cell.income, price: cell.price })} onClick={() => setChoice({ income: cell.income, price: cell.price })}
                onKeyDown={event => {
                  let row = i, col = j;
                  if (event.key === 'ArrowUp') row--; else if (event.key === 'ArrowDown') row++;
                  else if (event.key === 'ArrowLeft') col--; else if (event.key === 'ArrowRight') col++;
                  else if (event.key === 'Home') col = 0; else if (event.key === 'End') col = grid.prices.length - 1; else return;
                  event.preventDefault(); row = Math.max(0, Math.min(grid.incomes.length - 1, row)); col = Math.max(0, Math.min(grid.prices.length - 1, col));
                  event.currentTarget.closest('table')?.querySelector<HTMLButtonElement>(`button[data-row="${row}"][data-col="${col}"]`)?.focus();
                }}><strong>{value}</strong></button></td>;
            })}</tr>)}</tbody>
          </table>
        </div>
        <div className="cash-scale"><span className="baseline-key"><i aria-hidden="true" />Your inputs</span>{metric === 'surplus' && <span className="cash-scale-values"><span>{fmtSignedCurrency(scale.min)}</span><i aria-hidden="true" style={{ background: `linear-gradient(90deg, ${cashTint(scale.min, scale.magnitude)}, white ${zeroPosition}%, ${cashTint(scale.max, scale.magnitude)})` }} /><span>{fmtSignedCurrency(scale.max)}/mo</span></span>}</div>
      </> : <div className="curve-panel">
        <label className="curve-price"><span>Home price to explore</span><FormattedNumberInput aria-label="Home price to explore" value={selected.price} onChange={price => setChoice({ ...selected, price })} prefix="$" /></label>
        <IncomeCurve inputs={inputs} price={selected.price} minIncome={gridConfig.income_min} maxIncome={gridConfig.income_max} income={selected.income} cushion={target} onIncome={value => setChoice({ ...selected, income: value })} />
      </div>}
      <div className="explore-selection" aria-live="polite" aria-atomic="true">
        <div><p>{fmtCurrency(selected.income)} income · {fmtCurrency(selected.price)} home{current ? ' · Your inputs' : ''}</p>
          <strong className={cash.state === 'deficit' ? 'short' : ''}>{fmtCurrency(Math.abs(cash.amount))}<small>/mo {cash.state === 'deficit' ? 'short' : 'left'}</small></strong>
          <span>{cash.gap === 0 ? 'Meets your cushion' : `${fmtCurrency(Math.abs(cash.gap))} ${cash.gap < 0 ? 'below' : 'above'} your ${fmtCurrency(target)} cushion`}</span>
          <span className={budget.cashFits === false ? 'short' : 'selection-cash'}>{budget.cashFits === null ? 'Upfront cash not checked' : budget.cashFits ? 'Upfront cash covered' : `${fmtCurrency(-(budget.cashGap ?? 0))} upfront cash short`}{inputs.down_payment_pct < 0.2 ? ' · Mortgage insurance excluded' : ''}</span>
        </div>
        <div className="selection-actions"><button className="button small" onClick={() => setViewChoice(view === 'matrix' ? 'curve' : 'matrix')}>{view === 'matrix' ? 'See income sensitivity' : 'Compare prices'}</button><button className="text-button" onClick={() => selectCell(selected.income, selected.price)}>Full breakdown<ArrowRightIcon /></button></div>
      </div>
      <div className="explore-context"><PlanContext compact /></div>
    </section>
    <IncomeRangeCard compact homePrice={selected.price} />
    <details className="card explore-details"><summary>Thresholds & assumptions<ChevronDownIcon /></summary><div>
      <div className="income-thresholds"><div><span>Income for your cushion at this price</span><strong>{incomeText(cushionIncome)}</strong></div><div><span>Income for $0 left each month</span><strong>{incomeText(breakEvenIncome)}</strong></div></div>
      <p className="footnote">Income changes keep your budget’s earner proportions. Spending and savings stay fixed; money left includes your cushion. Thresholds round up to $1,000. Annual pay is spread over 12 months; variable-pay timing is not modeled.</p>
      <p className="footnote">A shortfall means the full spending and savings plan needs adjustment or cash from elsewhere. Color shows the amount left, not income reliability. Upfront cash is checked separately.</p>
      {view === 'matrix' && <label className="metric-select">Grid values<select value={metric} onChange={event => setMetric(event.target.value as Metric)}><option value="surplus">Monthly money left</option><option value="pitia">PITIA / gross income</option><option value="all_in">All ownership / gross income</option></select></label>}
    </div></details>
    <GridConfigModal />
  </div>;
}
