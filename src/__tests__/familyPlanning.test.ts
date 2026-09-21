import { describe, expect, it } from 'vitest';
import { createDefaultInputs, migrateInputs } from '../components/InputPanel/defaults.ts';
import { computeExpenseScenarioTotal, getExpenseBuilderSummary, syncLivingExpensesFromBuilder } from '../engine/expenseBuilder.ts';
import { childItemAmount, computeChildTotal, createChild } from '../engine/familyCosts.ts';
import { activePlanLabel, compareFamilyPlans, normalizeFamilyInputs, setChildCount, startFamilyPlans, unreviewedChildren, updateFamilyChild, upgradeFamilyBuilder } from '../engine/familyPlanning.ts';
import { computeBudget, DEFAULT_PURCHASE_PLAN, gridAroundBaseline } from '../engine/planningEngine.ts';
import { computeScenario } from '../engine/cashflowEngine.ts';
import { computeGrid } from '../engine/gridEngine.ts';
import type { ExpenseScenario, ScenarioInputs } from '../engine/types.ts';

const input = () => createDefaultInputs();
const family = () => input().expense_builder!.scenarios.find(s => s.id === 'with_child')!;
const today = () => input().expense_builder!.scenarios.find(s => s.id === 'current')!;
let nextId = 0;
const id = () => `test_child_${nextId++}`;
function withScenario(scenario: ExpenseScenario, inputs = input()): ScenarioInputs {
  return syncLivingExpensesFromBuilder({ ...inputs, expense_builder: { ...inputs.expense_builder!, active_scenario_id: scenario.id,
    scenarios: inputs.expense_builder!.scenarios.map(s => s.id === scenario.id ? scenario : s) } });
}
function withCost(scenario: ExpenseScenario, index: number, key: string, amount: number) {
  const child = scenario.children![index];
  return updateFamilyChild(scenario, child.id, { items: child.items.map(item => item.id === key ? { ...item, amount_monthly: amount } : item) });
}

describe('child counts and independent costs', () => {
  it('preserves the original example budget while separating its single child', () => {
    expect(computeExpenseScenarioTotal(today())).toBe(4600);
    expect(computeExpenseScenarioTotal(family())).toBe(9200);
    expect(computeChildTotal(family().children![0])).toBe(4600);
    expect(family().buckets.some(b => b.id === 'child_family')).toBe(false);
    expect(input().living_expenses_monthly).toBe(9200);
  });
  it('new children have zero costs and explicitly need review', () => {
    const child = createChild('a', 'Child 1');
    expect(computeChildTotal(child)).toBe(0);
    expect(child.reviewed).toBe(false);
    expect(child.stage).toBe('unspecified');
    expect(unreviewedChildren({ ...today(), children: [child] })).toBe(1);
  });
  it.each([0, 1, 2, 3, 8])('%i children do not multiply the shared household budget', count => {
    const plan = setChildCount(today(), count, id);
    expect(plan.children!.filter(c => c.included)).toHaveLength(count);
    expect(computeExpenseScenarioTotal(plan)).toBe(4600);
  });
  it('two children can have different stages and care amounts', () => {
    let plan = setChildCount(family(), 2, id);
    plan = updateFamilyChild(plan, plan.children![1].id, { stage: 'school', care: 'after_school' });
    plan = withCost(plan, 1, 'daycare', 700);
    plan = withCost(plan, 1, 'activities_classes', 150);
    expect(computeExpenseScenarioTotal(plan)).toBe(10050);
    expect(plan.children![0].stage).toBe('preschool');
    expect(plan.children![1].stage).toBe('school');
  });
  it('zero children removes all child costs but preserves every saved entry', () => {
    const zero = setChildCount(family(), 0, id);
    expect(computeExpenseScenarioTotal(zero)).toBe(4600);
    expect(zero.children![0].items).toEqual(family().children![0].items);
    expect(unreviewedChildren(zero)).toBe(0);
    expect(setChildCount(zero, 1, id)).toEqual(family());
  });
  it('removing and restoring children preserves custom costs, stages, and IDs', () => {
    let plan = setChildCount(family(), 3, id);
    plan = withCost(plan, 1, 'daycare', 1250);
    plan = withCost(plan, 2, 'child_medical', 75);
    const restored = setChildCount(setChildCount(plan, 0, id), 3, id);
    expect(restored).toEqual(plan);
    expect(computeExpenseScenarioTotal(restored)).toBe(10525);
  });
  it('bounds a count without creating fractional or unlimited children', () => {
    expect(setChildCount(today(), 2.9, id).children).toHaveLength(2);
    expect(setChildCount(today(), 100, id).children).toHaveLength(20);
    expect(setChildCount(today(), -1, id).children).toHaveLength(0);
    const plan = family();
    expect(setChildCount(plan, NaN, id)).toBe(plan);
  });
  it('does not overwrite entered amounts when a life stage changes', () => {
    const plan = family(), child = plan.children![0];
    const next = updateFamilyChild(plan, child.id, { stage: 'teen', reviewed: false });
    expect(computeExpenseScenarioTotal(next)).toBe(9200);
    expect(next.children![0].items).toEqual(child.items);
    expect(unreviewedChildren(next)).toBe(1);
  });
  it('no regular paid care excludes only regular childcare, then restores it', () => {
    const plan = family(), child = plan.children![0];
    const noCare = updateFamilyChild(plan, child.id, { care: 'no_regular_care' });
    expect(computeExpenseScenarioTotal(noCare)).toBe(5700);
    expect(noCare.children![0].items.find(i => i.id === 'daycare')!.amount_monthly).toBe(3500);
    expect(computeExpenseScenarioTotal(updateFamilyChild(noCare, child.id, { care: 'part_time' }))).toBe(9200);
  });
  it('disabled items remain excluded after changing care arrangements', () => {
    const child = family().children![0];
    const disabled = { ...child, items: child.items.map(item => ({ ...item, enabled: false })) };
    expect(computeChildTotal(disabled)).toBe(0);
    expect(childItemAmount({ ...disabled, care: 'no_regular_care' }, disabled.items[0])).toBe(0);
  });
  it('counts education savings exactly once as a protected living commitment', () => {
    const i = withScenario(family());
    const noEducation = withCost(family(), 0, 'education_savings', 0);
    expect(computeScenario(withScenario(noEducation)).surplus_monthly - computeScenario(i).surplus_monthly).toBeCloseTo(250, 8);
    expect(i.after_tax_retirement_monthly).toBe(0);
  });
  it('allows zero-cost children to be explicitly reviewed', () => {
    const plan = setChildCount(today(), 1, id);
    const reviewed = updateFamilyChild(plan, plan.children![0].id, { reviewed: true });
    expect(unreviewedChildren(reviewed)).toBe(0);
    expect(computeExpenseScenarioTotal(reviewed)).toBe(4600);
  });
});

describe('preserving saved plans', () => {
  it.each([
    ['saved inputs', (i: ScenarioInputs) => migrateInputs(JSON.parse(JSON.stringify(i)))],
    ['live inputs', normalizeFamilyInputs],
  ] as const)('renames the family snapshot in %s without changing costs, selection, or custom labels', (_, normalize) => {
    const i = input();
    const previous = { ...i, expense_builder: { ...i.expense_builder!, scenarios: [
      { ...today(), label: 'Current' },
      { ...family(), label: 'Family plan' },
      { ...structuredClone(family()), id: 'saved_two_children', label: 'Two children, part-time care' },
    ] } };
    const normalized = normalize(previous);
    expect(normalized.expense_builder!.scenarios.map(s => [s.id, s.label])).toEqual([
      ['current', 'Today'], ['with_child', 'Future family'], ['saved_two_children', 'Two children, part-time care'],
    ]);
    expect(normalized.expense_builder!.active_scenario_id).toBe('with_child');
    expect(normalized.expense_builder!.scenarios.map(s => [s.buckets, s.children])).toEqual(previous.expense_builder.scenarios.map(s => [s.buckets, s.children]));
    const before = computeBudget(previous, 2000), after = computeBudget(normalized, 2000);
    // Ignore the echoed input labels when comparing every computed value.
    expect({ ...after, result: { ...after.result, inputs: undefined } }).toEqual({ ...before, result: { ...before.result, inputs: undefined } });
    expect(normalize(normalized)).toEqual(normalized);
  });
  it('keeps intentionally named primary snapshots during normalization', () => {
    const i = input();
    const customNames = { ...i, expense_builder: { ...i.expense_builder!, scenarios: [
      { ...today(), label: 'Life in Seattle' }, { ...family(), label: 'After parental leave' },
    ] } };
    expect(normalizeFamilyInputs(customNames)).toEqual(customNames);
  });
  it('migrates a legacy child bucket once, including disabled and custom lines', () => {
    const i = input(), old = family();
    const legacy = { ...old, label: 'With child', children: undefined, buckets: [...old.buckets, { id: 'child_family', label: 'Child / family', expanded: true, items: [
      ...old.children![0].items.map(item => ({ ...item, enabled: item.id !== 'daycare' })),
      { id: 'custom_therapy', label: 'Therapy', amount_monthly: 123, enabled: true, is_default: false, is_custom: true },
    ] }] };
    const saved = { ...i, expense_builder: { ...i.expense_builder!, scenarios: [today(), legacy, { ...structuredClone(legacy), id: 'custom', label: 'Custom' }] } };
    const migrated = migrateInputs(saved);
    expect(migrated.living_expenses_monthly).toBe(5823);
    expect(migrated.expense_builder!.scenarios.find(s => s.id === 'with_child')!.label).toBe('Future family');
    expect(migrated.expense_builder!.scenarios.find(s => s.id === 'custom')!.children![0].items.at(-1)!.label).toBe('Therapy');
    expect(migrateInputs(JSON.parse(JSON.stringify(migrated)))).toEqual(migrated);
  });
  it('keeps an existing custom plan active with identical costs', () => {
    const i = input();
    const custom = { ...family(), id: 'custom', label: 'Custom' };
    const migrated = migrateInputs({ ...i, expense_builder: { ...i.expense_builder!, active_scenario_id: 'custom', scenarios: [today(), family(), custom] } });
    expect(migrated.expense_builder!.active_scenario_id).toBe('custom');
    expect(migrated.living_expenses_monthly).toBe(9200);
    expect(activePlanLabel(migrated)).toBe('Saved custom');
  });
  it('preserves manual mode until the user explicitly starts family plans', () => {
    const i = migrateInputs({ living_expenses_monthly: 8888 });
    expect(i.living_expenses_monthly).toBe(8888);
    expect(i.expense_builder!.mode).toBe('manual');
    expect(compareFamilyPlans(i, 2000, DEFAULT_PURCHASE_PLAN)).toEqual([]);
    const started = startFamilyPlans(i);
    expect(started.living_expenses_monthly).toBe(8888);
    expect(started.expense_builder!.mode).toBe('categories');
    expect(compareFamilyPlans(started, 2000, DEFAULT_PURCHASE_PLAN).map(s => s.total)).toEqual([8888, 8888]);
    expect(migrateInputs(JSON.parse(JSON.stringify(started)))).toEqual(started);
  });
  it('archives old category drafts during manual conversion and is idempotent', () => {
    const i = input();
    const manual = { ...i, living_expenses_monthly: 7654, expense_builder: { ...i.expense_builder!, mode: 'manual' as const } };
    const next = startFamilyPlans(manual);
    expect(next.expense_builder!.scenarios.find(s => s.id === 'saved_with_child')!.children).toEqual(family().children);
    expect(next.living_expenses_monthly).toBe(7654);
    expect(startFamilyPlans(next)).toBe(next);
  });
  it('can reconcile existing child costs out of a manual shared total', () => {
    const started = startFamilyPlans(migrateInputs({ living_expenses_monthly: 7000 }));
    let plan = setChildCount(started.expense_builder!.scenarios[0], 1, id);
    plan = withCost({ ...plan, shared_monthly: 5000 }, 0, 'daycare', 2000);
    expect(withScenario(plan, started).living_expenses_monthly).toBe(7000);
  });
  it('preserves both older archives and newer edits through repeated manual conversions', () => {
    const first = startFamilyPlans(migrateInputs({ living_expenses_monthly: 7000 }));
    const edited = withScenario({ ...first.expense_builder!.scenarios[0], shared_monthly: 6123 }, first);
    const second = startFamilyPlans({ ...edited, living_expenses_monthly: 8000, expense_builder: { ...edited.expense_builder!, mode: 'manual' } });
    expect(second.expense_builder!.scenarios.find(s => s.id === 'saved_current_2')!.shared_monthly).toBe(6123);
    expect(second.expense_builder!.scenarios.find(s => s.id === 'saved_current')).toEqual(first.expense_builder!.scenarios.find(s => s.id === 'saved_current'));
    expect(second.living_expenses_monthly).toBe(8000);
  });
  it('keeps valid costs on reload when a scenario consists only of child costs', () => {
    const i = withScenario({ ...family(), buckets: [] });
    expect(migrateInputs(JSON.parse(JSON.stringify(i))).living_expenses_monthly).toBe(4600);
  });
  it('recovers damaged child data using the last saved manual total', () => {
    const i = input();
    const damaged = { ...i, living_expenses_monthly: 7777, expense_builder: { ...i.expense_builder!, scenarios: [{ ...family(), children: [{ items: null }] }] } };
    const recovered = migrateInputs(damaged);
    expect(recovered.expense_builder!.mode).toBe('manual');
    expect(recovered.living_expenses_monthly).toBe(7777);
    expect(Number.isFinite(computeBudget(recovered, 2000).ceiling)).toBe(true);
  });
  it('fills missing snapshot slots without dropping an older custom scenario', () => {
    const base = input().expense_builder!;
    const next = upgradeFamilyBuilder({ ...base, active_scenario_id: 'custom', scenarios: [{ ...family(), id: 'custom' }] });
    expect(next.scenarios.map(s => s.id)).toEqual(['custom', 'current', 'with_child']);
    expect(next.scenarios.map(computeExpenseScenarioTotal)).toEqual([9200, 9200, 9200]);
    expect(next.active_scenario_id).toBe('custom');
  });
});

describe('one consistent affordability model', () => {
  it('comparison uses the same surplus and ceiling as the selected plan', () => {
    const i = input(), original = structuredClone(i);
    const compared = compareFamilyPlans(i, 2000, DEFAULT_PURCHASE_PLAN);
    expect(compared.map(p => p.total)).toEqual([4600, 9200]);
    for (const p of compared) {
      expect(p.budget).toEqual(computeBudget(withScenario(p.scenario, i), 2000));
    }
    expect(compared[0].budget.result.surplus_monthly - compared[1].budget.result.surplus_monthly).toBeCloseTo(4600, 8);
    expect(i).toEqual(original);
  });
  it('an extra $1,000 child cost reduces surplus by $1,000 and price capacity by the ownership-cost slope', () => {
    const base = computeBudget(input(), 2000);
    const next = computeBudget(withScenario(withCost(family(), 0, 'daycare', 4500)), 2000);
    expect(base.result.surplus_monthly - next.result.surplus_monthly).toBeCloseTo(1000, 8);
    expect(base.ceiling - next.ceiling).toBeCloseTo(1000 / (base.costPer100K / 100000), 8);
    expect(next.result.tax).toEqual(base.result.tax);
  });
  it('cash-limited snapshots still show different monthly surplus', () => {
    const cash = { ...DEFAULT_PURCHASE_PLAN, enabled: true, available_cash: 400000 };
    const compared = compareFamilyPlans(input(), 2000, cash);
    expect(compared[0].budget.ceiling).toBe(compared[1].budget.ceiling);
    expect(compared[0].budget.result.surplus_monthly).not.toBe(compared[1].budget.result.surplus_monthly);
  });
  it('grid and breakdown agree for a multi-child plan at baseline and other incomes', () => {
    let plan = setChildCount(family(), 2, id);
    plan = withCost(plan, 1, 'daycare', 2500);
    const i = withScenario(plan), grid = computeGrid(i, gridAroundBaseline(i, 2000));
    for (const row of grid.cells) for (const cell of row) {
      const scenario = computeScenario({ ...i, earner1_wages_annual: cell.income / 2, earner2_wages_annual: cell.income / 2, home_price: cell.price });
      expect(cell.surplus_monthly).toBeCloseTo(scenario.surplus_monthly, 8);
    }
  });
  it('audited child and shared subtotals sum to the same living total', () => {
    const i = withScenario(withCost(setChildCount(family(), 2, id), 1, 'daycare', 1800));
    const summary = getExpenseBuilderSummary(i.expense_builder);
    expect(summary.actualTotal).toBe(4600);
    expect(summary.childTotal).toBe(6400);
    expect(summary.total).toBe(i.living_expenses_monthly);
  });
  it('editing Future family never mutates Today or changes which plan is in use', () => {
    const i = withScenario(today());
    const familyDraft = withCost(family(), 0, 'daycare', 9000);
    const edited = syncLivingExpensesFromBuilder({ ...i, expense_builder: { ...i.expense_builder!, scenarios: [today(), familyDraft] } });
    expect(edited.living_expenses_monthly).toBe(4600);
    expect(edited.expense_builder!.active_scenario_id).toBe('current');
    expect(compareFamilyPlans(edited, 2000, DEFAULT_PURCHASE_PLAN)[1].total).toBe(14700);
  });
});

// This path represents an already-open app receiving the family UI through HMR.
// It deliberately bypasses migrateInputs, which only runs on initial page load.
describe('legacy state retained in an open session', () => {
  function legacyLiveInputs(): ScenarioInputs {
    const i = input();
    return { ...i, expense_builder: { ...i.expense_builder!, scenarios: i.expense_builder!.scenarios.map(s => ({
      ...s, label: s.id === 'current' ? 'Current' : 'With child', children: undefined,
      buckets: [...s.buckets, ...(s.children?.length ? [{ id: 'child_family', label: 'Child / family', expanded: false, items: structuredClone(s.children[0].items) }] : [])],
    })) } };
  }
  it('normalizes the live plan before reading its label, child count, and financial results', () => {
    const legacy = legacyLiveInputs();
    const normalized = normalizeFamilyInputs(legacy);
    const [current, withChild] = compareFamilyPlans(normalized, 2000, DEFAULT_PURCHASE_PLAN);
    expect(current.scenario.label).toBe('Today');
    expect(current.count).toBe(0);
    expect(withChild.scenario.label).toBe('Future family');
    expect(withChild.count).toBe(1);
    expect(withChild.total).toBe(9200);
    expect(withChild.budget.result.surplus_monthly).toBeCloseTo(2916.20, 2);
    expect(normalized.living_expenses_monthly).toBe(legacy.living_expenses_monthly);
    expect(normalized.expense_builder!.active_scenario_id).toBe('with_child');
    expect(legacy.expense_builder!.scenarios[1].children).toBeUndefined();
  });
  it('retains edits made before a live-session normalization', () => {
    const legacy = legacyLiveInputs();
    legacy.earner1_wages_annual = 234567;
    legacy.expense_builder!.scenarios[1].buckets.at(-1)!.items[0].amount_monthly = 2789;
    const normalized = normalizeFamilyInputs(legacy);
    expect(normalized.earner1_wages_annual).toBe(234567);
    expect(normalized.living_expenses_monthly).toBe(8489);
    expect(compareFamilyPlans(normalized, 2000, DEFAULT_PURCHASE_PLAN)[1].count).toBe(1);
    expect(normalizeFamilyInputs(normalized)).toEqual(normalized);
  });
  it('keeps an intentionally zero-child Future family at zero', () => {
    const zero = withScenario(setChildCount(family(), 0, id));
    const normalized = normalizeFamilyInputs(zero);
    const compared = compareFamilyPlans(normalized, 2000, DEFAULT_PURCHASE_PLAN)[1];
    expect(compared.count).toBe(0);
    expect(compared.total).toBe(4600);
    expect(normalized.expense_builder!.scenarios[1].children).toEqual(zero.expense_builder!.scenarios[1].children);
  });
  it('normalizes old metadata without replacing a live manual estimate', () => {
    const legacy = legacyLiveInputs();
    const normalized = normalizeFamilyInputs({ ...legacy, living_expenses_monthly: 8123, expense_builder: { ...legacy.expense_builder!, mode: 'manual' } });
    expect(normalized.living_expenses_monthly).toBe(8123);
    expect(normalized.expense_builder!.mode).toBe('manual');
    expect(compareFamilyPlans(normalized, 2000, DEFAULT_PURCHASE_PLAN)).toEqual([]);
  });
});
