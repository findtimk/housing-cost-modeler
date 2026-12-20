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
const change: FlexPlan = { pay: { 1: 200_000, 2: 200_000 }, floors: { living: 8_950 } };
let host: HTMLDivElement;
let root: Root;

function render(inputs = usual, plan = change, cushion = 500) {
  const result = computeFlexibility(inputs, cushion, plan);
  act(() => root.render(<PlanDetails inputs={inputs} cushion={cushion} plan={plan} result={result} />));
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
function vary(earner: 1 | 2) {
  const control = host.querySelector('select')!;
  act(() => {
    control.value = String(earner);
    control.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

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

describe('price and what-if pay comparison', () => {
  it('opens on the adjusted plan and previews another cell without changing the budget', async () => {
    expect(host.querySelectorAll('details')).toHaveLength(2);
    expect(host.querySelector('table')).toBeNull();
    await toggle(0);
    expect(host.querySelectorAll('button')).toHaveLength(25);
    expect(host.querySelectorAll('button[tabindex="0"]')).toHaveLength(1);
    expect(readout()).toContain('$532/mo left');
    expect(readout()).toContain('$32 above your cushion');
    const next = host.querySelector<HTMLButtonElement>('button[aria-label^="$200,000 pay, $1,700,000 home"]')!;
    act(() => next.click());
    expect(picked()).toBe(next);
    expect(next.dataset.status).toBe('tight');
    expect(readout()).toContain('$425,000 down');
    expect(readout()).toContain('$317 below your cushion');
    await toggle(0);
    await toggle(0);
    expect(readout()).toContain('$412,500 down');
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

  it('keeps the $500k + $0 budget intact when switching which pay to vary', async () => {
    const plan = { ...change, pay: { 1: 500_000, 2: 0 } };
    render(usual, plan);
    await toggle(0);
    const control = host.querySelector('select')!;
    expect(control.labels?.[0].textContent).toContain('Vary pay for');
    expect(control.value).toBe('1');
    expect(host.textContent).toContain('Earner 2 stays at $0/year');
    expect(picked().dataset.cell).toBe('2-2');
    expect(readout()).toContain('$500,000 household income');
    const budget = computeFlexibility(usual, 500, plan).adjusted;
    const monthly = fmtSignedCurrency(budget.result.surplus_monthly);
    expect(picked().getAttribute('aria-label')).toContain(monthly);
    act(() => host.querySelector<HTMLButtonElement>('[data-cell="1-2"]')!.click());
    act(() => control.focus());
    vary(2);
    expect(document.activeElement).toBe(control);
    expect(host.textContent).toContain('Earner 1 stays at $500,000/year');
    expect(picked().dataset.cell).toBe('0-2');
    expect(picked().getAttribute('aria-label')).toContain(monthly);
    expect(readout()).toContain('$500,000 household income');
    act(() => host.querySelector<HTMLButtonElement>('[data-cell="1-2"]')!.click());
    expect(readout()).toContain('$525,000 household income');
    expect(plan.pay).toEqual({ 1: 500_000, 2: 0 });
  });

  it('defaults to the higher what-if pay and resets the preview when either wage changes', async () => {
    render(usual, { ...change, pay: { 1: 180_000, 2: 240_000 } });
    await toggle(0);
    expect(host.querySelector('select')!.value).toBe('2');
    for (const [one, two, total] of [[185_000, 240_000, '425,000'], [185_000, 230_000, '415,000']] as const) {
      act(() => host.querySelector<HTMLButtonElement>('[data-cell="3-2"]')!.click());
      render(usual, { ...change, pay: { 1: one, 2: two } });
      expect(picked().dataset.cell).toBe('2-2');
      expect(host.textContent).toContain('Earner 1 stays at $185,000/year');
      expect(readout()).toContain(`$${total} household income`);
    }
  });

  it('holds the partner’s wages fixed when switching earners, including zero and irregular inputs', async () => {
    await toggle(0);
    const plan = { ...change, pay: { 1: 250_000, 2: 0 } };
    render({ ...usual, home_price: 27_300 }, plan, 0);
    vary(2);
    expect(picked().getAttribute('aria-label')).toContain('$0 pay, $27,300 home');
    expect(picked().dataset.cell).toBe('0-0');
    expect(host.querySelectorAll('button[data-status="tight"]')).toHaveLength(0);
    act(() => host.querySelector<HTMLButtonElement>('[data-cell="1-1"]')!.click());
    expect(readout()).toContain('$275,000 household income');
    const scenario = computeScenario({ ...usual, earner2_wages_annual: 25_000, home_price: 77_300, living_expenses_monthly: 8_950 });
    expect(picked().getAttribute('aria-label')).toContain(fmtSignedCurrency(scenario.surplus_monthly));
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
  expect(host.textContent).toContain('What-if pay');
  expect(host.querySelector('thead th:nth-child(3)')?.textContent).toBe('What-if');
  expect(line('Money left')).toEqual(['+$2,577', '−$468', '+$532']);
  expect(line('Vs. cushion')).toEqual(['+$2,077', '−$968', '+$32']);
  expect(line('Housing')).toEqual(['-$11,505', '-$11,505', '-$11,505']);
  expect(host.textContent).toContain('$412,500');
  expect(host.textContent).toContain('$33,000');
  expect(host.querySelector('button, input')).toBeNull();
  render(usual, { ...change, floors: { ...change.floors, retirement: 2_500 } });
  expect(line('Money left')).toEqual(['+$2,577', '−$468', '+$912']);
  expect(line('Pre-tax retirement')).toEqual(['-$3,000', '-$3,000', '-$2,500']);
  expect(line('Federal income tax')[2]).not.toBe(line('Federal income tax')[1]);
});
