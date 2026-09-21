import type { ExpenseBuilderState, ExpenseScenario, FamilyChild, ScenarioInputs } from './types.ts';
import { computeExpenseScenarioTotal, createDefaultExpenseBuilder, getActiveExpenseScenario, syncLivingExpensesFromBuilder } from './expenseBuilder.ts';
import { createChild } from './familyCosts.ts';
import { computeBudget, type PurchasePlan } from './planningEngine.ts';

export function upgradeFamilyBuilder(builder: ExpenseBuilderState): ExpenseBuilderState {
  const scenarios = builder.scenarios.map(scenario => {
    const legacy = scenario.buckets.filter(bucket => bucket.id === 'child_family');
    const children = scenario.children ?? (legacy.length ? [{
      ...createChild(`legacy_${scenario.id}`, 'Child 1'), reviewed: true,
      items: legacy.flatMap(bucket => bucket.items.map(item => ({ ...item }))),
    }] : []);
    const label = scenario.id === 'current' && ['Current', 'Today'].includes(scenario.label) ? 'Today'
      : scenario.id === 'with_child' && ['With child', 'Family plan', 'Future family'].includes(scenario.label) ? 'Future family'
      : scenario.label === 'Custom' ? 'Saved custom' : scenario.label;
    return { ...scenario, label,
      children, buckets: legacy.length && scenario.children === undefined ? scenario.buckets.filter(bucket => bucket.id !== 'child_family') : scenario.buckets };
  });
  // Unusual older saves may have only one scenario. Copy it without inventing costs.
  for (const [id, label] of [['current', 'Today'], ['with_child', 'Future family']]) {
    if (!scenarios.some(s => s.id === id)) scenarios.push({ ...structuredClone(scenarios[0]), id, label });
  }
  return { ...builder, scenarios, active_scenario_id: scenarios.some(s => s.id === builder.active_scenario_id) ? builder.active_scenario_id : scenarios[0].id };
}

/** Also normalize live state retained by Fast Refresh, not just a saved-page load. */
export function normalizeFamilyInputs(inputs: ScenarioInputs): ScenarioInputs {
  if (!inputs.expense_builder) return inputs;
  return syncLivingExpensesFromBuilder({ ...inputs, expense_builder: upgradeFamilyBuilder(inputs.expense_builder) });
}

/** Opt-in conversion keeps a manual total intact and adds no children implicitly. */
export function startFamilyPlans(inputs: ScenarioInputs): ScenarioInputs {
  const builder = inputs.expense_builder ?? createDefaultExpenseBuilder('manual');
  if (builder.mode === 'categories') return inputs;
  const saved = builder.scenarios.filter(s => s.id !== 'current' && s.id !== 'with_child');
  const snapshots: ExpenseScenario[] = [['current', 'Today'], ['with_child', 'Future family']].map(([id, label]) => ({
    id, label, buckets: [], children: [], shared_monthly: inputs.living_expenses_monthly,
  }));
  // Keep category drafts available when converting an existing manual plan.
  const usedIds = new Set(saved.map(s => s.id));
  const archives = builder.scenarios.filter(s => s.id === 'current' || s.id === 'with_child').map(s => {
    let id = `saved_${s.id}`, suffix = 1;
    while (usedIds.has(id)) { suffix++; id = `saved_${s.id}_${suffix}`; }
    usedIds.add(id);
    return { ...structuredClone(s), id, label: `Saved ${s.label.toLowerCase()}${suffix > 1 ? ` (${suffix})` : ''}` };
  });
  return syncLivingExpensesFromBuilder({ ...inputs, expense_builder: {
    ...builder, mode: 'categories', active_scenario_id: 'current', source: 'user_edited', scenarios: [...snapshots, ...saved, ...archives],
  } });
}

export function setChildCount(scenario: ExpenseScenario, count: number, makeId: () => string): ExpenseScenario {
  if (!Number.isFinite(count)) return scenario;
  const target = Math.max(0, Math.min(20, Math.floor(count)));
  const children = (scenario.children ?? []).map(child => ({ ...child }));
  let active = children.filter(child => child.included).length;
  for (let i = children.length - 1; i >= 0 && active > target; i--) {
    if (children[i].included) { children[i].included = false; active--; }
  }
  for (const child of children) {
    if (active >= target) break;
    if (!child.included) { child.included = true; active++; }
  }
  while (active < target) {
    children.push(createChild(makeId(), `Child ${children.length + 1}`)); active++;
  }
  return { ...scenario, children };
}

export function updateFamilyChild(scenario: ExpenseScenario, id: string, patch: Partial<FamilyChild>): ExpenseScenario {
  return { ...scenario, children: (scenario.children ?? []).map(child => child.id === id ? { ...child, ...patch } : child) };
}

export function unreviewedChildren(scenario?: ExpenseScenario): number {
  return scenario?.children?.filter(child => child.included && !child.reviewed).length ?? 0;
}

export function activePlanLabel(inputs: ScenarioInputs): string {
  return inputs.expense_builder?.mode === 'categories' ? getActiveExpenseScenario(inputs.expense_builder)?.label ?? 'Living costs' : 'Manual estimate';
}

export function compareFamilyPlans(inputs: ScenarioInputs, cushion: number, purchase: PurchasePlan) {
  const builder = inputs.expense_builder;
  if (!builder || builder.mode !== 'categories') return [];
  return ['current', 'with_child'].flatMap(id => {
    const scenario = builder.scenarios.find(s => s.id === id);
    if (!scenario) return [];
    const planInputs = syncLivingExpensesFromBuilder({ ...inputs, expense_builder: { ...builder, active_scenario_id: id } });
    return [{ scenario, budget: computeBudget(planInputs, cushion, purchase), total: computeExpenseScenarioTotal(scenario),
      count: scenario.children?.filter(child => child.included).length ?? 0, pending: unreviewedChildren(scenario) }];
  });
}
