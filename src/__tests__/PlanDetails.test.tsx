// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlanDetails } from '../components/PlanDetails.tsx';
import { createDefaultInputs } from '../engine/defaults.ts';
import { fmtGap, fmtSignedCurrency } from '../components/shared/formatters.ts';
import { computeFlexibility, type FlexPlan } from '../engine/flexibility.ts';
import { computeScenario } from '../engine/cashflowEngine.ts';
import type { ScenarioInputs } from '../engine/types.ts';

const usual: ScenarioInputs = {
  ...createDefaultInputs(),
  home_price: 1_650_000, down_payment_pct: 0.25, apr: 0.068,
  earner1_wages_annual: 250_000, earner2_wages_annual: 200_000,
  pre_tax_retirement_monthly: 3_000, after_tax_retirement_monthly: 1_000,
  expense_builder: undefined, living_expenses_monthly: 9_950,
};
const change: FlexPlan = { pay: { 1: 200_000, 2: 200_000 }, changes: { living: 8_950 } };
let host: HTMLDivElement;
let root: Root;

function render(inputs = usual, plan = change, cushion = 500) {
  const result = computeFlexibility(inputs, cushion, plan);
  act(() => root.render(<PlanDetails inputs={inputs} cushion={cushion} result={result} />));
}

async function toggle(index: number) {
  const disclosure = host.querySelectorAll('details')[index];
  await act(async () => {
    const settled = new Promise(resolve => disclosure.addEventListener('toggle', resolve, { once: true }));
    disclosure.querySelector('summary')!.click();
    await settled;
  });
}

const picked = () => host.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')!;
const readout = () => host.querySelector('[aria-live="polite"]')!.textContent;
const cell = (row: number, column: number) => host.querySelector<HTMLButtonElement>(`[data-cell="${row}-${column}"]`)!;
const rowLabels = () => Array.from(host.querySelectorAll('tbody th'), th => th.textContent);

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  render();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe('household income and home price comparison', () => {
  it('opens on the adjusted plan and previews another cell without changing the budget', async () => {
    expect(host.querySelectorAll('details')).toHaveLength(2);
    expect(host.querySelector('table')).toBeNull();
    await toggle(0);
    expect(host.querySelectorAll('button')).toHaveLength(25);
    expect(host.querySelectorAll('button[tabindex="0"]')).toHaveLength(1);
    expect(readout()).toContain('$532/mo left');
    expect(readout()).toContain('$32 above your cushion');
    const next = host.querySelector<HTMLButtonElement>('button[aria-label^="$400,000 household income, $1,700,000 home"]')!;
    act(() => next.click());
    expect(picked()).toBe(next);
    expect(next.dataset.status).toBe('tight');
    expect(readout()).toContain('Down payment (25%) $425,000');
    expect(readout()).toContain('$317 below your cushion');
    await toggle(0);
    await toggle(0);
    expect(readout()).toContain('Down payment (25%) $412,500');
  });

  it('moves the active Tab stop by keyboard and stops at the edge', async () => {
    await toggle(0);
    act(() => picked().focus());
    for (const [key, position] of [
      ['ArrowDown','3-2'], ['ArrowLeft','3-1'], ['ArrowUp','2-1'], ['ArrowRight','2-2'],
      ['Home','2-0'], ['ArrowLeft','2-0'], ['End','2-4'], ['ArrowRight','2-4'],
    ]) {
      act(() => { picked().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); });
      expect(document.activeElement).toBe(picked());
      expect(picked().dataset.cell).toBe(position);
      expect(picked().tabIndex).toBe(0);
    }
    expect(picked().dataset.status).toBe('deficit');
    expect(readout()).toContain('$165/mo short');
  });

  it('reproduces all 25 single-income cells across lower and higher household pay', async () => {
    const plan = { pay: { 1: 452_000, 2: 0 }, changes: { living: 10_075, retirement: 4000 } };
    render({ ...usual, home_price: 1_800_000 }, plan);
    await toggle(0);
    expect(host.querySelector('select')).toBeNull();
    expect(host.textContent).toContain('100% / 0%');
    expect(rowLabels()).toEqual(['$402K', '$427K', '$452K', '$477K', '$502K']);
    expect(picked()).toBe(cell(2, 2));
    expect(readout()).toContain('$452,000 household income · $1,800,000 home');
    expect(readout()).toContain('$1,845/mo left');
    expect(readout()).toContain('Down payment (25%) $450,000');
    const matrix = [
      [-502, -851, -1200, -1548, -1897],
      [1020, 671, 323, -26, -375],
      [2542, 2193, 1845, 1496, 1148],
      [4064, 3716, 3367, 3019, 2670],
      [5465, 5116, 4768, 4419, 4070],
    ];
    matrix.forEach((row, i) => row.forEach((left, j) => {
      expect(cell(i, j).querySelector('.pd-wide')!.textContent).toBe(fmtSignedCurrency(left));
      expect(cell(i, j).dataset.status).toBe(left < 0 ? 'deficit' : left < 500 ? 'tight' : 'fits');
    }));
    act(() => cell(1, 2).click());
    expect(readout()).toContain('$177 below your cushion');
    expect(cell(2, 2).querySelector('.pd-marker')).not.toBeNull();
    expect(plan.pay).toEqual({ 1: 452_000, 2: 0 });
  });

  it.each([
    [500000, 0, 475000, 0, '100% / 0%'],
    [0, 500000, 0, 475000, '0% / 100%'],
    [300000, 200000, 285000, 190000, '60% / 40%'],
    [250000, 250000, 237500, 237500, '50% / 50%'],
    [225111, 137654, 225111 * 337765 / 362765, 137654 * 337765 / 362765, '62.054% / 37.946%'],
  ] as const)('keeps the exact split for %i and %i with earner-specific deductions', async (one, two, lowerOne, lowerTwo, split) => {
    const inputs = { ...usual, earner2_pfml_exempt: true, earner2_wa_cares_exempt: true };
    const plan = { ...change, pay: { 1: one, 2: two } };
    render(inputs, plan);
    await toggle(0);
    expect(host.textContent).toContain(split);
    expect(picked()).toBe(cell(2, 2));
    const monthly = computeFlexibility(inputs, 500, plan).adjusted.result.surplus_monthly;
    expect(picked().ariaLabel).toContain(fmtSignedCurrency(monthly));
    const lower = computeScenario({ ...inputs, earner1_wages_annual: lowerOne,
      earner2_wages_annual: lowerTwo, living_expenses_monthly: 8950 });
    expect(cell(1, 2).ariaLabel).toContain(fmtSignedCurrency(lower.surplus_monthly));
  });

  it('resets the preview when pay, the split alone, or the price changes', async () => {
    await toggle(0);
    for (const [one, two, price] of [[220000, 200000, 1650000], [220000, 230000, 1650000],
      [450000, 0, 1650000], [450000, 0, 1750000]]) {
      act(() => cell(3, 2).click());
      render({ ...usual, home_price: price }, { ...change, pay: { 1: one, 2: two } });
      expect(picked()).toBe(cell(2, 2));
      expect(readout()).toContain(`$${(one + two).toLocaleString('en-US')} household income`);
    }
  });

  it('starts at zero without negative axes and explains the equal split for higher rows', async () => {
    await toggle(0);
    render({ ...usual, home_price: 27_300 }, { ...change, pay: { 1: 0, 2: 0 } }, 0);
    expect(picked().ariaLabel).toContain('$0 household income, $27,300 home');
    expect(picked()).toBe(cell(0, 0));
    expect(rowLabels()).toEqual(['$0', '$25K', '$50K', '$75K', '$100K']);
    expect(host.textContent).toContain('split equally');
    expect(host.querySelectorAll('button[data-status="tight"]')).toHaveLength(0);
    act(() => cell(1, 1).click());
    expect(readout()).toContain('$25,000 household income');
    const scenario = computeScenario({ ...usual, earner1_wages_annual: 12_500, earner2_wages_annual: 12_500,
      home_price: 77_300, living_expenses_monthly: 8_950 });
    expect(picked().ariaLabel).toContain(fmtSignedCurrency(scenario.surplus_monthly));
  });

  it('uses cents for a sub-dollar difference, including a near miss after changing the cushion', async () => {
    expect([0, -0.004, -0.005, 0.25, -0.75, 1, -1532.15].map(fmtGap))
      .toEqual(['$0', '$0', '$0.01', '$0.25', '$0.75', '$1', '$1,532']);
    await toggle(0);
    render(usual, change, 532.25);
    expect(picked().dataset.status).toBe('tight');
    expect(readout()).toContain('$0.19 below your cushion');
    render(usual, change, 532);
    expect(picked().dataset.status).toBe('fits');
    expect(readout()).toContain('$0.06 above your cushion');
  });
});

it('reconciles all three cash flows and shows upfront amounts without requiring confirmation', async () => {
  await toggle(1);
  function line(name: string) {
    const labels = Array.from(host.querySelectorAll('tbody th'));
    return Array.from(labels.find(th => th.textContent === name)!.parentElement!.querySelectorAll('td'), td => td.textContent);
  }
  expect(Array.from(host.querySelectorAll('.pd-ledger:first-child thead th'), th => th.textContent))
    .toEqual(['Monthly cash flow', 'Baseline', 'Income only', 'What-if']);
  expect(host.querySelector('thead th:nth-child(3)')?.textContent).toBe('Income only');
  expect(line('Money left')).toEqual(['+$2,577', '−$468', '+$532']);
  expect(line('Vs. cushion')).toEqual(['+$2,077', '−$968', '+$32']);
  expect(line('Housing')).toEqual(['-$11,505', '-$11,505', '-$11,505']);
  expect(host.textContent).toContain('$412,500');
  expect(host.textContent).toContain('$33,000');
  expect(host.querySelector('button, input')).toBeNull();
  render(usual, { ...change, changes: { ...change.changes, retirement: 2_500 } });
  expect(line('Money left')).toEqual(['+$2,577', '−$468', '+$912']);
  expect(line('Pre-tax retirement')).toEqual(['-$3,000', '-$3,000', '-$2,500']);
  expect(line('Federal income tax')[2]).not.toBe(line('Federal income tax')[1]);
});
