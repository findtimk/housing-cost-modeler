// @vitest-environment jsdom
/// <reference types="vitest/jsdom" />
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../components/App.tsx';
import { createDefaultInputs } from '../engine/defaults.ts';
import { getActiveExpenseScenario, syncLivingExpensesFromBuilder } from '../engine/expenseBuilder.ts';
import { loadWorkspace } from '../engine/workspace.ts';

let host: HTMLDivElement;
let root: Root;

// jsdom has a dialog element but no native modal stack.
const dialog = HTMLDialogElement.prototype;
const stubDialog = typeof dialog.showModal !== 'function';
beforeAll(() => {
  if (stubDialog) {
    dialog.showModal = function () { this.open = true; };
    dialog.close = function () { this.open = false; };
  }
});
afterAll(() => {
  if (stubDialog) {
    Reflect.deleteProperty(dialog, 'showModal');
    Reflect.deleteProperty(dialog, 'close');
  }
});

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('localStorage', jsdom.window.localStorage);
  vi.stubGlobal('Storage', jsdom.window.Storage);
  window.localStorage.clear();
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

function mount() {
  act(() => root.render(<StrictMode><App /></StrictMode>));
}

function reload() {
  act(() => root.render(null));
  mount();
}

// Synthetic legacy save with $9,950 in monthly living costs and no cuts selected.
function mountFamily() {
  const inputs = {
    ...createDefaultInputs(),
    home_price: 1_650_000, down_payment_pct: 0.25, apr: 0.068,
    earner1_wages_annual: 250_000, earner2_wages_annual: 200_000,
    pre_tax_retirement_monthly: 3000, after_tax_retirement_monthly: 1000,
  };
  const rows = getActiveExpenseScenario(inputs.expense_builder)!.buckets.flatMap(b => b.items);
  rows.find(r => r.id === 'travel_vacation')!.amount_monthly = 1500;
  rows.find(r => r.id === 'restaurants_bars')!.amount_monthly = 850;
  rows.find(r => r.id === 'shopping')!.amount_monthly = 375;
  window.localStorage.setItem('home-affordability-inputs', JSON.stringify(syncLivingExpensesFromBuilder(inputs)));
  window.localStorage.setItem('home-affordability-grid-config', JSON.stringify({ surplus_threshold: 500 }));
  mount();
}

function button(name: string, scope: Element = host) {
  const match = [...scope.querySelectorAll('button')].find(b => (b.ariaLabel ?? b.textContent) === name);
  if (!match) throw new Error('Missing button ' + name);
  return match;
}

function click(name: string, scope?: Element) {
  act(() => button(name, scope).click());
}

function field(name: string) {
  const input = [...host.querySelectorAll('input')].find(i => i.ariaLabel === name) ??
    [...host.querySelectorAll('dialog label')].find(label => label.firstElementChild?.textContent === name)?.querySelector('input');
  if (!input) throw new Error('Missing field ' + name);
  return input;
}

function type(input: HTMLInputElement, value: string) {
  act(() => {
    input.focus();
    // Dispatch a user edit without updating React's value tracker beforehand.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function enter(name: string, value: string) {
  const input = field(name);
  type(input, value);
  act(() => input.blur());
}

function press(input: HTMLInputElement, key: string) {
  act(() => { input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); });
}

const first = 'Earner 1 what-if annual income';
const second = 'Earner 2 what-if annual income';
const household = () => text('output[aria-label="What-if annual household income"]');

function text(selector: string) {
  return host.querySelector(selector)!.textContent;
}

function balances() {
  return [...host.querySelectorAll('[aria-label="Scenario comparison"] > table tbody tr')].map(row =>
    row.querySelector('td')!.firstChild!.textContent);
}

function setChanges() {
  enter('Travel monthly plan', '750');
  enter('Dining out monthly plan', '600');
}

describe('affordability workspace', () => {
  it('identifies $411K as annual income while keeping baseline expenses and savings separate', () => {
    mount();
    enter('Home price', '1700000');
    enter(first, '388000');
    enter(second, '23000');
    expect(text('.income-context')).toContain('Baseline $450,000/yr');
    expect(household()).toBe('$411,000');
    expect(text('.basis')).toBe('Based on $411,000 in annual household income');
    expect(text('.hero')).toContain('$1,546 left / month');
    expect(text('.hero')).toContain('$1,046 above your $500 cushion');
    expect(text('.home-cost')).toContain('Down payment (25%) $425,000');
    expect(text('.impact-note')).toContain('maintain your planned spending and savings');
    expect(text('.comparison')).toContain('Baseline');
    expect(text('.comparison')).toContain('Income change only');
    expect(host.textContent).not.toMatch(/\busual\b/i);
    click('Budget settings');
    expect(text('dialog')).toContain('Baseline annual income');
    expect(text('dialog')).toContain('Baseline household income $450,000/yr');
    expect(text('dialog')).toContain('Reset to baseline');
    click('Cancel');
    enter('Travel monthly plan', '800');
    expect(text('.basis')).toBe('Based on $411,000 in annual household income');
    expect(text('.comparison')).toContain('Income + spending changes');
    expect(text('.impact-note')).toContain('Your spending changes free up $250/mo');
    click('Reset to baseline');
    expect(household()).toBe('$450,000');
    expect(field('Travel monthly plan').value).toBe('800');
    expect(text('.comparison')).toContain('Spending changes');
    expect(text('.comparison')).not.toContain('Income change only');
  });

  it('names savings changes even when there are no spending edits', () => {
    mount();
    enter('After-tax savings monthly plan', '1200');
    expect(text('.comparison')).toContain('Income + savings changes');
    expect(text('.impact-note')).toContain('Your savings changes use $200/mo more');
    click('Reset to baseline');
    expect(text('.comparison')).toContain('Savings changes');
    enter('Travel monthly plan', '850');
    expect(text('.comparison')).toContain('Spending & savings changes');
    expect(text('.impact-note')).toContain('balance out');
    click('Reset changes');
    expect(balances()).toEqual([]);
  });

  it('separates the selected home from the price limit and explains one pay cut at a time', () => {
    mount();
    click('Today');
    enter('Home price', '2000000');
    enter(first, '228000');
    expect(text('.hero')).toContain('At $2,000,000 · Today');
    expect(text('.hero')).toContain('$5,669 left / month');
    expect(text('.hero')).toContain('$5,169 above your $500 cushion');
    expect(text('.income-room')).toContain('$89,000 less per year');
    expect(text('.income-path')).toContain('$453,000 to about $364,000/yr');
    expect(text('.income-room details')).toContain('If Earner 2 earns $225,000/yr, Earner 1 needs about $139,000/yr');
    expect(text('.income-room details')).toContain('If Earner 1 earns $228,000/yr, Earner 2 needs about $136,000/yr');
    expect(balances()).toEqual(['+$5,486', '+$5,669']);
    expect(text('.comparison')).toContain('$2,715,000');
    expect(text('[data-testid="budget-ceiling"]')).toBe('$2,741,000');
    expect(text('[data-testid="down"]')).toBe('$500,000');
    click('Reset to baseline');
    expect(balances()).toEqual([]);
    click('Future family');
    expect(text('.hero')).toContain('$886 left / month');
  });

  it('lets the user choose, change and remove childcare without editing their baseline', () => {
    mountFamily();
    const care = 'Child 1 · Regular childcare';
    click('Choose items');
    act(() => field(care).click());
    click('Cancel');
    expect(text('.lifestyle')).not.toContain(care);
    click('Choose items');
    act(() => field(care).click());
    act(() => field('Groceries').click());
    click('Apply choices');
    expect(field(care + ' monthly plan').value).toBe('3,500');
    enter(care + ' monthly plan', '4100');
    expect(balances()).toEqual(['+$2,577', '−$468', '−$1,068']);
    click('Today');
    expect(text('.lifestyle')).not.toContain(care);
    click('Future family');
    reload();
    expect(field(care + ' monthly plan').value).toBe('4,100');
    click('Remove ' + care + ' adjustment');
    expect(balances()).toEqual(['+$2,577', '−$468']);
    expect(text('.lifestyle')).toContain('Groceries');
    click('Undo last change');
    expect(field(care + ' monthly plan').value).toBe('4,100');
    click('Reset changes');
    expect(field(care + ' monthly plan').value).toBe('3,500');
    expect(balances()).toEqual(['+$2,577', '−$468']);
  });

  it('keeps an imported custom budget selectable after switching to a standard plan', () => {
    const inputs = createDefaultInputs();
    const builder = inputs.expense_builder!;
    const extra = { ...structuredClone(builder.scenarios[0]), label: 'Saved plan', id: 'custom' };
    builder.scenarios.push(extra);
    builder.active_scenario_id = extra.id;
    window.localStorage.setItem('home-affordability-inputs', JSON.stringify(inputs));
    mount();
    const plans = host.querySelector<HTMLSelectElement>('.workspace-heading select')!;
    function choose(id: string) {
      act(() => {
        plans.value = id;
        plans.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }
    expect(plans.value).toBe('custom');
    enter('Travel monthly plan', '100');
    choose('current');
    expect(plans.value).toBe('current');
    expect(field('Travel monthly plan').value).not.toBe('100');
    choose('custom');
    expect(field('Travel monthly plan').value).toBe('100');
    reload();
    expect(text('[aria-label="Spending and savings"]')).toContain('Saved plan');
  });

  it('shows how the $250k + $200k household reaches its cushion at $200k + $200k', () => {
    mountFamily();
    expect(field(first).value).toBe('200,000');
    expect(text('[data-testid="down"]')).toBe('$412,500');
    expect(text('[aria-label="Home and income"]')).toContain('$11,505/mo');
    expect(text('[aria-label="Home and income"]')).toContain('−$3,045/mo');
    expect(balances()).toEqual(['+$2,577', '−$468']);
    expect(button('Reset changes').disabled).toBe(true);
    expect(text('[data-testid="budget-ceiling"]')).toBe('$1,511,000');
    setChanges();
    expect(balances()).toEqual(['+$2,577', '−$468', '+$532']);
    expect(text('[data-testid="budget-ceiling"]')).toBe('$1,654,000');
    expect(text('.impact-note')).toContain('free up $1,000/mo');
    expect(text('.hero')).toContain('$32 above');
    expect(text('.income-room details')).toContain('Earner 1 needs about $200,000/yr');
    enter('Monthly cushion', '750');
    expect(balances()[2]).toBe('+$532');
    expect(text('.hero')).toContain('$218 below');
  });

  it.each([true, false])('keeps $500k + $0 independent in either entry order and across reload (zero first: %s)', zeroFirst => {
    mountFamily();
    const baseline = balances()[0];
    if (zeroFirst) {
      enter(second, '0');
      expect(household()).toBe('$200,000');
      enter(first, '$500,000');
    } else {
      enter(first, '500000');
      expect(household()).toBe('$700,000');
      enter(second, '0');
    }
    expect(household()).toBe('$500,000');
    expect(field('Adjust ' + first).value).toBe('500000');
    expect(field('Adjust ' + second).value).toBe('0');
    expect(balances()[0]).toBe(baseline);
    expect(text('.basis')).toContain('$500,000 in annual household income');
    const saved = loadWorkspace(window.localStorage);
    expect(saved.inputs).toMatchObject({ earner1_wages_annual: 250000, earner2_wages_annual: 200000 });
    expect(saved.pay).toEqual({ 1: 500000, 2: 0 });
    reload();
    expect(field(first).value).toBe('500,000');
    expect(field(second).value).toBe('0');
    expect(household()).toBe('$500,000');
    expect(balances()[0]).toBe(baseline);
    click('Reset to baseline');
    expect(balances()).toEqual([]);
    expect(text('.hero')).toContain('$2,577 left');
    expect(button('Reset to baseline').disabled).toBe(true);
    expect(household()).toBe('$450,000');
    click('Undo last change');
    expect(household()).toBe('$500,000');
    expect(field(second).value).toBe('0');
  });

  it('permits two zero salaries and a single earner on either side using only the keyboard', () => {
    mountFamily();
    press(field('Adjust ' + first), 'Home');
    press(field('Adjust ' + second), 'Home');
    expect(household()).toBe('$0');
    press(field('Adjust ' + first), 'End');
    expect(household()).toBe('$500,000');
    expect(field(second).value).toBe('0');
    const single = balances();
    press(field('Adjust ' + first), 'Home');
    press(field('Adjust ' + second), 'End');
    expect(field(first).value).toBe('0');
    expect(household()).toBe('$500,000');
    expect(balances()).toEqual(single);
    click('Undo last change');
    expect(household()).toBe('$0');
    click('Redo change');
    expect(household()).toBe('$500,000');
  });

  it('calculates pay thresholds, take-home and adjusted costs from the exact two-earner split', () => {
    mountFamily();
    setChanges();
    enter(first, '$190,000');
    expect(balances()).toEqual(['+$2,577', '−$1,077', '−$77']);
    expect(household()).toBe('$390,000');
    enter('Adjust ' + second, '150150');
    expect(field(second).value).toBe('150,000');
    expect(field(first).value).toBe('190,000');
    expect(household()).toBe('$340,000');
    enter(first, '250000');
    expect(balances()).toEqual(['+$2,577', '−$266', '+$734']);
    expect(text('.income-room details')).toContain('Earner 2 needs about $146,000/yr');
    reload();
    expect(balances()).toEqual(['+$2,577', '−$266', '+$734']);
    expect(household()).toBe('$400,000');
    enter(second, '0');
    expect(household()).toBe('$250,000');
    enter(first, '500000');
    expect(text('.impact-note')).toContain('meet your target without cuts');
    expect(text('[data-testid="budget-ceiling"]')).toBe('$2,655,000');
  });

  it('shows after-tax cash released, annual savings sacrificed and reversible Reset changes', () => {
    mountFamily();
    setChanges();
    enter('Pre-tax retirement monthly plan', '$2,500');
    expect(text('[aria-label="Spending and savings"]')).toContain('+$380');
    expect(balances()[2]).toBe('+$912');
    enter('After-tax savings monthly plan', '800');
    enter('Shopping monthly plan', '250');
    expect(text('[aria-label="Spending and savings"]')).toContain('$8,400 less saved per year');
    expect(balances()[2]).toBe('+$1,237');
    click('Reset changes');
    expect(balances().at(-1)).toBe('−$468');
    expect(field('Travel monthly plan').value).toBe('1,500');
    expect(button('Reset changes').disabled).toBe(true);
    click('Undo last change');
    expect(balances()[2]).toBe('+$1,237');
    expect(field('Pre-tax retirement monthly plan').value).toBe('2,500');
    click('Redo change');
    reload();
    expect(balances().at(-1)).toBe('−$468');
    expect(button('Reset changes').disabled).toBe(true);
  });

  it('recomputes the down payment and both shortfalls while keeping the price limit stable', () => {
    mountFamily();
    setChanges();
    enter('Home price', '$1,950,000');
    expect(text('[data-testid="down"]')).toBe('$487,500');
    expect(text('[data-testid="budget-ceiling"]')).toBe('$1,654,000');
    expect(balances()).toEqual(['+$485', '−$2,560', '−$1,560']);
    expect(text('.comparison')).toContain('$15 below');
    expect(text('.hero')).toContain('$2,060 below');
    click('Increase home price by $50,000');
    expect(text('[data-testid="down"]')).toBe('$500,000');
    click('Decrease home price by $50,000');
    expect(field('Home price').value).toBe('1,950,000');
    expect(host.querySelector('dialog')).toBeNull();
  });

  it('compares $1.95M and $2.05M homes after a $500k to $450k income change', () => {
    mountFamily();
    click('Budget settings');
    enter('Earner 1', '300000');
    click('Save settings');
    expect(field(first).value).toBe('200,000');
    enter(first, '250000');
    setChanges();
    enter('Home price', '1950000');
    expect(balances()).toEqual(['+$3,341', '+$485', '+$1,485']);
    expect(text('.comparison')).toContain('$15 below');
    enter('Home price', '2050000');
    expect(balances()).toEqual(['+$2,644', '−$212', '+$788']);
    expect(text('.comparison')).toContain('$712 below');
    expect(text('[data-testid="budget-ceiling"]')).toBe('$2,091,000');
    expect(text('[data-testid="down"]')).toBe('$512,500');
  });

  it('accepts exact monthly plans, groups keystrokes and handles invalid or out-of-range edits', () => {
    mountFamily();
    const travel = field('Travel monthly plan');
    type(travel, '7');
    type(travel, '723.14');
    press(travel, 'Enter');
    expect(travel.value).toBe('723.14');
    expect(field('Adjust travel').value).toBe('723.14');
    click('Undo last change');
    expect(travel.value).toBe('1,500');
    enter(first, 'bad');
    enter(first, '150000.99');
    enter(first, '');
    expect(field(first).value).toBe('200,000');
    enter('Travel monthly plan', '1600');
    expect(balances()[2]).toBe('−$568');
    type(field(first), '20000001');
    expect(field(first).getAttribute('aria-invalid')).toBe('true');
    expect(text('[role="alert"]')).toContain('20,000,000');
    act(() => field(first).blur());
    expect(field(first).value).toBe('20,000,000');
    expect(travel.value).toBe('1,600');
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it('keeps keyboard slider edits inside the same bounds as numeric entries', () => {
    mountFamily();
    const shopping = field('Adjust shopping');
    press(shopping, 'Home');
    expect(field('Shopping monthly plan').value).toBe('0');
    press(shopping, 'ArrowRight');
    expect(field('Shopping monthly plan').value).toBe('25');
    press(shopping, 'End');
    expect(field('Shopping monthly plan').value).toBe('750');
    click('Reset changes');
    expect(button('Reset changes').disabled).toBe(true);
    click('Budget settings');
    enter('Earner 1', '20,000,000');
    click('Save settings');
    press(field('Adjust ' + first), 'End');
    expect(field(first).value).toBe('20,000,000');
  });

  it('keeps Today and Future family expenses and monthly plans separate across reloads', () => {
    mountFamily();
    setChanges();
    click('Today');
    expect(text('.plan-context')).toContain('Baseline living costs $4,600/mo');
    expect(field('Travel monthly plan').value).toBe('1,050');
    expect(button('Reset changes').disabled).toBe(true);
    enter('Travel monthly plan', '400');
    enter('After-tax savings monthly plan', '900');
    click('Future family');
    reload();
    expect(button('Future family').getAttribute('aria-pressed')).toBe('true');
    expect(field('Travel monthly plan').value).toBe('750');
    expect(field('After-tax savings monthly plan').value).toBe('1,000');
    expect(balances()[2]).toBe('+$532');
    click('Reset changes');
    click('Today');
    expect(field('Travel monthly plan').value).toBe('400');
    expect(field('After-tax savings monthly plan').value).toBe('900');
  });

  it('converts a manual estimate to family plans without applying its cuts to child costs', () => {
    window.localStorage.setItem('home-affordability-inputs', JSON.stringify({ living_expenses_monthly: 5200 }));
    mount();
    enter('Living costs monthly plan', '4800');
    click('Edit budget');
    click('Create Today & Future family');
    click('Future family', host.querySelector('dialog')!);
    click('Children & care 0');
    click('Add a child');
    enter('Child 1: Regular childcare monthly amount', '1200');
    click('Save & use Future family');
    expect(text('.plan-context')).toContain('Baseline living costs $6,400/mo');
    expect(field('Shared living costs monthly plan').value).toBe('5,200');
    expect(button('Reset changes').disabled).toBe(true);
    enter('Shared living costs monthly plan', '0');
    expect(text('[aria-label="Spending and savings"]')).toContain('+$5,200');
    click('Undo last change');
    click('Undo last change');
    expect(field('Living costs monthly plan').value).toBe('4,800');
  });

  it('discards settings drafts and saves the mortgage and wages as one undoable change', () => {
    mountFamily();
    click('Edit mortgage terms');
    expect(field('Interest rate').value).toBe('6.8');
    enter('Down payment', '15');
    enter('Earner 1', '300000');
    click('Cancel');
    expect(button('Undo last change').disabled).toBe(true);
    expect(text('[data-testid="down"]')).toBe('$412,500');
    click('Budget settings');
    expect(field('Earner 1').value).toBe('250,000');
    enter('Earner 1', '300000');
    enter('Down payment', '15');
    click('Save settings');
    expect(text('[aria-label="Home and income"]')).toContain('mortgage insurance');
    expect(text('[aria-label="Home and income"]')).toContain('$500,000');
    expect(text('[data-testid="down"]')).toBe('$247,500');
    click('Undo last change');
    expect(balances()[0]).toBe('+$2,577');
    click('Redo change');
    reload();
    expect(text('[data-testid="down"]')).toBe('$247,500');
    expect(field(first).value).toBe('200,000');
    expect(household()).toBe('$400,000');
    click('Reset to baseline');
    expect(household()).toBe('$500,000');
  });

  it('previews expenses without altering the budget and saves shared and child changes together', () => {
    mountFamily();
    setChanges();
    click('Edit budget');
    enter('Food: Restaurants & Bars monthly amount', '950');
    expect(text('[data-testid="family-editor-total"]')).toBe('$10,050');
    expect(balances()[0]).toBe('+$2,577');
    click('Close family planner');
    click('Edit budget');
    expect(text('[data-testid="family-editor-total"]')).toBe('$9,950');
    enter('Food: Restaurants & Bars monthly amount', '950');
    click('Children & care 1');
    enter('Child 1: Regular childcare monthly amount', '3750');
    expect(text('[data-testid="family-editor-total"]')).toBe('$10,300');
    click('Save expenses');
    // The dining adjustment absorbs the extra $100. The extra $250 for care stays.
    expect(balances()).toEqual(['+$2,227', '−$818', '+$282']);
    click('Undo last change');
    expect(balances()[2]).toBe('+$532');
    click('Redo change');
    reload();
    expect(balances()[2]).toBe('+$282');
  });

  it('drops disabled categories from both spending and available cuts, and can undo that change', () => {
    mountFamily();
    setChanges();
    click('Edit budget');
    act(() => field('Include Food: Restaurants & Bars').click());
    click('Save expenses');
    expect(host.querySelector('[aria-label="Dining out monthly plan"]')).toBeNull();
    expect(balances()).toEqual(['+$3,427', '+$382', '+$1,132']);
    expect(text('.comparison')).toContain('$118 below');
    click('Undo last change');
    expect(field('Dining out monthly plan').value).toBe('600');
    expect(balances()[2]).toBe('+$532');
    click('Redo change');
    click('Edit budget');
    act(() => field('Include Food: Restaurants & Bars').click());
    click('Save expenses');
    // Re-enabling a category starts protected, without reviving a hidden cut.
    expect(field('Dining out monthly plan').value).toBe('850');
    expect(balances()[2]).toBe('+$282');
  });

  it('closes a canceled dialog without saving, and lets the user undo an example reset', () => {
    mountFamily();
    setChanges();
    const legacy = window.localStorage.getItem('home-affordability-inputs');
    const trigger = button('Budget settings');
    act(() => { trigger.focus(); trigger.click(); });
    enter('Interest rate', '4.5');
    act(() => { host.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true })); });
    expect(document.activeElement).toBe(trigger);
    expect(balances()[2]).toBe('+$532');
    click('Budget settings');
    click('Reset to examples');
    click('Use examples');
    expect(host.textContent).toContain('Review sample budget');
    expect(field(first).value).toBe('175,000');
    click('Undo last change');
    reload();
    expect(window.localStorage.getItem('home-affordability-inputs')).toBe(legacy);
    expect(balances()[2]).toBe('+$532');
  });

  it('does not persist a price-map preview or an unsaved editor draft over the real inputs', async () => {
    mountFamily();
    setChanges();
    const saved = loadWorkspace(window.localStorage);
    const disclosure = host.querySelector<HTMLDetailsElement>('.pd details')!;
    await act(async () => {
      const toggled = new Promise(resolve => disclosure.addEventListener('toggle', resolve, { once: true }));
      disclosure.querySelector('summary')!.click();
      await toggled;
    });
    const preview = host.querySelector<HTMLButtonElement>('[data-cell="3-3"]')!;
    act(() => preview.click());
    expect(preview.getAttribute('aria-pressed')).toBe('true');
    expect(disclosure.textContent).toContain('$425,000 household income · $1,700,000 home');
    click('Edit budget');
    enter('Food: Groceries monthly amount', '900');
    expect(loadWorkspace(window.localStorage)).toEqual(saved);
    reload();
    expect(host.querySelector('dialog')).toBeNull();
    expect(host.querySelector<HTMLDetailsElement>('.pd details')!.open).toBe(false);
    expect(field('Home price').value).toBe('1,650,000');
    expect(field(first).value).toBe('200,000');
    expect(balances()[2]).toBe('+$532');
    expect(button('Undo last change').disabled).toBe(true);
  });
});
