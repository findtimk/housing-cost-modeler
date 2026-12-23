import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { CalculatorIcon, ChevronDownIcon, TableCellsIcon } from '@heroicons/react/24/outline';
import { computeScenario } from '../engine/cashflowEngine.ts';
import type { Earner, FlexPlan, FlexResult } from '../engine/flexibility.ts';
import type { ScenarioInputs } from '../engine/types.ts';
import { fmtCompactCurrency, fmtCurrency, fmtGap, fmtRate } from './shared/formatters.ts';
import './plan-details.css';

interface Props {
  inputs: ScenarioInputs;
  cushion: number;
  plan: FlexPlan;
  result: FlexResult;
}

function Disclosure({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>{icon}{title}<ChevronDownIcon className="pd-chevron" /></summary>
      {open && <div className="pd-content">{children}</div>}
    </details>
  );
}

// Keep the exact input on the axis, including when there aren't two lower values.
function axis(value: number, step: number) {
  const current = Math.min(2, Math.floor(value / step));
  return { current, values: Array.from({ length: 5 }, (_, i) => value + (i - current) * step) };
}

function moveCell(event: KeyboardEvent<HTMLButtonElement>, row: number, column: number) {
  switch (event.key) {
    case 'ArrowUp': row--; break;
    case 'ArrowDown': row++; break;
    case 'ArrowLeft': column--; break;
    case 'ArrowRight': column++; break;
    case 'Home': column = 0; break;
    case 'End': column = 4; break;
    default: return;
  }
  event.preventDefault();
  event.currentTarget.closest('table')?.querySelector<HTMLButtonElement>(
    `[data-cell="${row}-${column}"]`,
  )?.focus();
}

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 3 });

function balance(value: number) {
  const sign = value < -0.005 ? '−' : value > 0.005 ? '+' : '';
  return sign + fmtGap(value);
}

function smallAmount(amount: number) {
  if (Math.abs(amount) < 1) return balance(amount).replace('$', '');
  const rounded = Math.round(amount);
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '';
  const n = Math.abs(rounded);
  return sign + (n < 10_000 ? n : compact.format(n));
}

function status(left: number, cushion: number) {
  if (left < -0.005) return 'deficit';
  return left < cushion - 0.005 ? 'tight' : 'fits';
}

function PriceMap({ inputs, plan, cushion }: Omit<Props, 'result'>) {
  const [earner, setEarner] = useState<Earner>(plan.pay[2] > plan.pay[1] ? 2 : 1);
  const partner = earner === 1 ? 2 : 1;
  const other = plan.pay[partner];
  const salaryKey = earner === 1 ? 'earner1_wages_annual' : 'earner2_wages_annual';
  const pay = axis(plan.pay[earner], 25_000);
  const prices = axis(inputs.home_price, 50_000);
  const [preview, select] = useState<{ row: number; column: number } | null>(null);
  const selection = preview ?? { row: pay.current, column: prices.current };
  const rows = pay.values.map(salary => prices.values.map(price => {
    const result = computeScenario({ ...inputs, [salaryKey]: salary, home_price: price });
    return { salary, price, left: result.surplus_monthly };
  }));
  const picked = rows[selection.row][selection.column];
  const gap = picked.left - cushion;
  return (
    <>
      <div className="pd-earner">
        <label>Vary pay for
          <select value={earner} onChange={event => {
            setEarner(event.currentTarget.value === '1' ? 1 : 2);
            select(null);
          }}>
            <option value="1">Earner 1</option>
            <option value="2">Earner 2</option>
          </select>
        </label>
        <span>Earner {partner} stays at {fmtCurrency(other)}/year</span>
      </div>
      <p className="pd-note">
        Each cell shows dollars left per month with your planned spending. Rows show annual pay and columns show home prices.
        <span className="sr-only">Use the arrow keys to compare cells.</span>
      </p>
      <table className="pd-map" aria-label={`Monthly dollars left with your planned spending by earner ${earner} pay and home price`}>
        <thead>
          <tr>
            <th scope="col">Pay</th>
            {prices.values.map(price => <th key={price} scope="col" aria-label={fmtCurrency(price)}>
              {fmtCompactCurrency(price)}
            </th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, row) => <tr key={row}>
            <th scope="row" aria-label={fmtCurrency(cells[0].salary)}>{fmtCompactCurrency(cells[0].salary)}</th>
            {cells.map(({ salary, price, left }, column) => {
              const current = row === pay.current && column === prices.current;
              const selected = row === selection.row && column === selection.column;
              const state = status(left, cushion);
              const label = state === 'fits' ? 'meets cushion' : state === 'tight' ? 'below cushion' : 'deficit';
              return (
                <td key={column}>
                  <button type="button" data-cell={`${row}-${column}`} data-status={state}
                    aria-label={`${fmtCurrency(salary)} pay, ${fmtCurrency(price)} home, ${balance(left)} per month, ${label}${current ? ', your inputs' : ''}`}
                    aria-pressed={selected} tabIndex={selected ? 0 : -1}
                    onFocus={() => select({ row, column })} onClick={() => select({ row, column })}
                    onKeyDown={event => moveCell(event, row, column)}>
                    {current && <i className="pd-marker" />}
                    <span className="pd-wide">{balance(left)}</span>
                    <span className="pd-narrow">{smallAmount(left)}</span>
                  </button>
                </td>
              );
            })}
          </tr>)}
        </tbody>
      </table>
      <div className="pd-key">
        <span><i className="pd-marker" />Your inputs</span>
        <span><i data-status="deficit" />Deficit</span>
        {cushion > 0 && <span><i data-status="tight" />Below cushion</span>}
        <span><i data-status="fits" />Meets {fmtCurrency(cushion)} cushion</span>
      </div>
      <div className="pd-pick" aria-live="polite" aria-atomic="true">
        <div>
          <strong>Earner {earner} · {fmtCurrency(picked.salary)} pay · {fmtCurrency(picked.price)} home</strong>
          <p>{fmtCurrency(picked.salary + other)} household income · {fmtCurrency(picked.price * inputs.down_payment_pct)} down</p>
        </div>
        <div>
          <strong>{fmtGap(picked.left)}/mo {picked.left < -0.005 ? 'short' : 'left'}</strong>
          <p>{Math.abs(gap) <= 0.005 ? 'At your cushion' : `${fmtGap(gap)} ${gap > 0 ? 'above' : 'below'} your cushion`}</p>
        </div>
      </div>
    </>
  );
}

type Budget = FlexResult['usual'];
type LedgerLine = [label: string, value: (budget: Budget) => number, style?: 'total' | 'balance'];
const taxLines: LedgerLine[] = [
  ['Federal income tax', b => b.result.tax.federal_tax_annual / 12],
  ['Social Security', b => b.result.tax.ss_tax_annual / 12],
  ['Medicare', b => (b.result.tax.medicare_tax_annual + b.result.tax.addl_medicare_tax_annual) / 12],
  ['State income tax', b => b.result.tax.state_tax_annual / 12],
  ['WA leave & Cares', b => (b.result.tax.pfml_tax_annual + b.result.tax.wa_cares_tax_annual) / 12],
  ['Taxes & premiums', b => b.result.tax.taxes_monthly, 'total'],
];

function Ledger({ name, lines, result }: { name: string; lines: LedgerLine[]; result: FlexResult }) {
  const scenarios = result.comparisons.map(row => row.budget);
  return (
    <table className="pd-ledger" aria-label={name}>
      <thead><tr>{[name, ...result.comparisons.map(row => row.short)].map(text => <th key={text} scope="col">{text}</th>)}</tr></thead>
      <tbody>
        {lines.map(([label, value, style]) => <tr key={label} data-line={style}>
          <th scope="row">{label}</th>
          {scenarios.map((budget, i) => <td key={i}>
            {style === 'balance' ? balance(value(budget)) : fmtCurrency(value(budget) || 0)}
          </td>)}
        </tr>)}
      </tbody>
    </table>
  );
}

function Breakdown({ inputs, result, cushion }: Omit<Props, 'plan'>) {
  const home = result.usual.result.housing;
  const cashflow: LedgerLine[] = [
    ['Gross pay', b => b.result.gross_monthly],
    ['Taxes & premiums', b => -b.result.tax.taxes_monthly],
    ['Pre-tax retirement', b => -b.result.inputs.pre_tax_retirement_monthly],
  ];
  if (inputs.other_pre_tax_deductions_annual > 0) {
    cashflow.push(['Other deductions', b => -b.result.inputs.other_pre_tax_deductions_annual / 12]);
  }
  cashflow.push(
    ['Take-home pay', b => b.spendable, 'total'],
    ['Living costs', b => -b.result.living_expenses_monthly],
    ['After-tax savings', b => -b.result.after_tax_retirement_monthly],
    ['Housing', () => -home.housing_total_monthly],
    ['Money left', b => b.result.surplus_monthly, 'balance'],
    ['Vs. cushion', b => b.monthlyGap, 'balance'],
  );
  return (
    <>
      <p className="pd-note">
        Cash flow at {fmtCurrency(inputs.home_price)}. {result.payChanged && 'New pay keeps your usual spending and savings. '}
        {result.changesCount > 0 && 'Your plan includes your spending and savings changes. '}
        The {fmtCurrency(cushion)} cushion is part of the money left.
      </p>
      <div className="pd-breakdown">
        <div>
          <Ledger name="Monthly cash flow" lines={cashflow} result={result} />
          <Ledger name="Monthly taxes" lines={taxLines.filter(([label]) => inputs.state === 'WA' || label !== 'WA leave & Cares')} result={result} />
        </div>
        <div>
          <h3>Monthly housing</h3>
          <dl>
            <div><dt>Principal & interest</dt><dd>{fmtCurrency(home.pi_monthly)}</dd></div>
            <div><dt>Property tax · {fmtRate(inputs.property_tax_rate_annual)}/yr</dt><dd>{fmtCurrency(home.property_tax_monthly)}</dd></div>
            <div><dt>Insurance · {fmtRate(inputs.insurance_rate_annual)}/yr</dt><dd>{fmtCurrency(home.insurance_monthly)}</dd></div>
            <div><dt>Maintenance · {fmtRate(inputs.maintenance_rate_annual)}/yr</dt><dd>{fmtCurrency(home.maintenance_monthly)}</dd></div>
            <div><dt>HOA</dt><dd>{fmtCurrency(home.hoa_monthly)}</dd></div>
            <div data-line="total"><dt>Total housing</dt><dd>{fmtCurrency(home.housing_total_monthly)}</dd></div>
          </dl>
          <h3>Purchase and loan</h3>
          <dl>
            <div><dt>Home price</dt><dd>{fmtCurrency(inputs.home_price)}</dd></div>
            <div><dt>Down payment · {fmtRate(inputs.down_payment_pct)}</dt><dd>{fmtCurrency(inputs.home_price * inputs.down_payment_pct)}</dd></div>
            <div><dt>Loan · {inputs.term_years} years at {fmtRate(inputs.apr)}</dt><dd>{fmtCurrency(home.loan_amount)}</dd></div>
            <div><dt>Closing costs · 2% example</dt><dd>{fmtCurrency(inputs.home_price * 0.02)}</dd></div>
          </dl>
          <h3>About these estimates</h3>
          <p className="pd-note">
            Each extra $100,000 of home adds {fmtCurrency(result.usual.costPer100K)}/mo in housing costs and {fmtCurrency(inputs.down_payment_pct * 100_000)} down.
            Upfront costs don’t limit the price shown. Mortgage insurance is excluded.
          </p>
          <p className="pd-note">
            2026 · {inputs.filing_status === 'MFJ' ? 'Married filing jointly' : 'Single'} · {inputs.state} · {fmtRate(result.usual.result.tax.state_effective_rate)} effective state income tax.
            Annual pay is spread across 12 months. Taxes use the standard deduction and exclude itemizing and credits.
            Totals use unrounded amounts.
          </p>
        </div>
      </div>
    </>
  );
}

export function PlanDetails({ inputs, plan, result, cushion }: Props) {
  return (
    <div className="pd">
      <Disclosure title="Compare pay & home prices" icon={<TableCellsIcon />}>
        <PriceMap key={`${plan.pay[1]}-${plan.pay[2]}-${inputs.home_price}`}
          inputs={result.adjusted.result.inputs} plan={plan} cushion={cushion} />
      </Disclosure>
      <Disclosure title="Monthly breakdown" icon={<CalculatorIcon />}>
        <Breakdown inputs={inputs} result={result} cushion={cushion} />
      </Disclosure>
    </div>
  );
}
