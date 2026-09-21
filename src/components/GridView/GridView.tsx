import { useMemo, useState } from 'react';
import { useAppContext } from '../../context/useAppContext.ts';
import { computeGrid } from '../../engine/gridEngine.ts';
import { gridAroundBaseline } from '../../engine/planningEngine.ts';
import { fmtCompactCurrency, fmtCurrency, fmtPercent } from '../shared/formatters.ts';
import { GridConfigModal } from './GridConfigModal.tsx';
import { AdjustmentsHorizontalIcon, ViewfinderCircleIcon } from '@heroicons/react/24/outline';
import { PlanContext } from '../FamilyComparison.tsx';
import { InputReviewCue } from '../shared/InputReviewCue.tsx';

type Metric = 'surplus' | 'pitia' | 'all_in';
export function GridView() {
  const { inputs, gridConfig, selectCell, setGridConfig, toggleGridConfig } = useAppContext();
  const [metric, setMetric] = useState<Metric>('surplus');
  const [focus, setFocus] = useState([0, 0]);
  const grid = useMemo(() => computeGrid(inputs, gridConfig), [inputs, gridConfig]);
  const income = inputs.earner1_wages_annual + inputs.earner2_wages_annual;
  const target = gridConfig.surplus_threshold;
  const baselineVisible = grid.incomes.includes(income) && grid.prices.includes(inputs.home_price);
  return <div className="view-stack">
    <div className="view-heading"><div><p className="eyebrow">See the tradeoffs</p><h1>Income meets home price</h1><p>Compare incomes and home prices with the same living costs and savings.</p></div></div>
    <InputReviewCue />
    <PlanContext />
    <div className="explore-toolbar card"><div><span className="quiet-label">Your budget inputs</span><strong>{fmtCurrency(income)} income · {fmtCurrency(inputs.home_price)} home</strong><span className="field-help">Monthly cushion: {fmtCurrency(target)} · {baselineVisible ? 'Outlined in the grid' : 'Use Center on my inputs to include it'}</span></div><div className="button-row"><button className="button small" onClick={() => { setGridConfig(gridAroundBaseline(inputs, target)); setFocus([0, 0]); }}><ViewfinderCircleIcon />Center on my inputs</button><button className="button small" onClick={toggleGridConfig}><AdjustmentsHorizontalIcon />Grid range</button></div></div>
    <section className="card grid-card" aria-label="Income and home price comparison">
      <div className="grid-card-heading"><div><h2>{metric === 'surplus' ? 'Money left each month' : metric === 'pitia' ? 'Mortgage, tax, insurance & HOA / gross income' : 'All ownership costs / gross income'}</h2><p>{metric === 'surplus' ? 'After taxes, payroll deductions, savings, living costs, and housing.' : 'Ratios are reference values. Your budget is evaluated against the monthly cushion.'}</p></div><label className="metric-select">Show<select value={metric} onChange={e => setMetric(e.target.value as Metric)}><option value="surplus">Monthly surplus</option><option value="pitia">PITIA ratio</option><option value="all_in">All-in ratio</option></select></label></div>
      <div className="grid-scroll" tabIndex={0} aria-label="Scrollable comparison table">
        <table className="affordability-grid"><caption className="sr-only">Annual household income by home price. Use arrow keys between cells and Enter for a breakdown.</caption>
          <thead><tr><th scope="col" className="axis-label">Annual income<span>Home price →</span></th>{grid.prices.map(price => <th key={price} scope="col" title={fmtCurrency(price)}>{gridConfig.price_step >= 1000 ? fmtCompactCurrency(price) : fmtCurrency(price)}</th>)}</tr></thead>
          <tbody>{grid.incomes.map((rowIncome, i) => <tr key={rowIncome}><th scope="row" className={rowIncome === income ? 'baseline-axis' : ''}>{gridConfig.income_step >= 1000 ? fmtCompactCurrency(rowIncome) : fmtCurrency(rowIncome)}{rowIncome === income && <span>Your income</span>}</th>{grid.cells[i].map((cell, j) => {
            const current = cell.income === income && cell.price === inputs.home_price;
            const state = cell.surplus_monthly < 0 ? 'deficit' : cell.surplus_monthly < target ? 'below' : 'above';
            const value = metric === 'surplus' ? fmtCurrency(cell.surplus_monthly) : cell.income <= 0 ? '—' : fmtPercent(metric === 'pitia' ? cell.pitia_ratio : cell.all_in_ratio);
            return <td key={cell.price} className={metric === 'surplus' ? `cell-${state}` : 'cell-neutral'}><button
              data-row={i} data-col={j} tabIndex={focus[0] === i && focus[1] === j ? 0 : -1}
              className={current ? 'current-cell' : ''} aria-label={`${fmtCurrency(cell.income)} income, ${fmtCurrency(cell.price)} home: ${fmtCurrency(cell.surplus_monthly)} monthly surplus, ${state === 'above' ? 'cushion preserved' : state === 'below' ? 'below cushion' : 'monthly deficit'}${current ? ', your budget inputs' : ''}`}
              onFocus={() => setFocus([i, j])} onClick={() => selectCell(cell.income, cell.price)}
              onKeyDown={event => {
                let row = i, col = j;
                if (event.key === 'ArrowUp') row--; else if (event.key === 'ArrowDown') row++;
                else if (event.key === 'ArrowLeft') col--; else if (event.key === 'ArrowRight') col++;
                else if (event.key === 'Home') col = 0; else if (event.key === 'End') col = grid.prices.length - 1; else return;
                event.preventDefault(); row = Math.max(0, Math.min(grid.incomes.length - 1, row)); col = Math.max(0, Math.min(grid.prices.length - 1, col));
                event.currentTarget.closest('table')?.querySelector<HTMLButtonElement>(`button[data-row="${row}"][data-col="${col}"]`)?.focus();
              }}><strong>{value}</strong><span>{current ? 'Your inputs' : metric !== 'surplus' ? fmtCurrency(cell.surplus_monthly) + ' left' : state === 'above' ? 'Cushion kept' : state === 'below' ? 'Below cushion' : 'Deficit'}</span></button></td>;
          })}</tr>)}</tbody>
          <tfoot><tr><th scope="row">Break-even income<span>$0 left each month</span></th>{grid.break_even_incomes.map((floor, j) => <td key={grid.prices[j]}>{Number.isFinite(floor) ? fmtCompactCurrency(floor) : 'Not reached'}</td>)}</tr></tfoot>
        </table>
      </div>
      {metric === 'surplus' && <div className="grid-legend"><span><i className="legend-above" />Cushion preserved</span><span><i className="legend-below" />Positive, below cushion</span><span><i className="legend-deficit" />Monthly deficit</span></div>}
    </section>
    <p className="footnote">Select a cell for the full breakdown. Income changes keep your current earner proportions. The break-even row covers expenses and savings with $0 left; it does not preserve your cushion. Upfront cash is checked in Your budget and Breakdown.</p>
    {inputs.down_payment_pct < 0.2 && <div className="notice">These results exclude mortgage insurance. Below 20% down, allow for that additional cost.</div>}
    <GridConfigModal />
  </div>;
}
