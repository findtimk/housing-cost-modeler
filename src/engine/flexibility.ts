import { getActiveExpenseScenario } from './expenseBuilder.ts';
import { CHILD_COST_LABELS } from './familyCosts.ts';
import { computeBudget } from './planningEngine.ts';
import { SS_WAGE_BASE } from './taxConstants2026.ts';
import type { ScenarioInputs } from './types.ts';

export type Earner = 1 | 2;
export const QUICK_KEYS = ['travel', 'dining', 'shopping', 'living', 'retirement', 'savings'] as const;
export type FlexKey = typeof QUICK_KEYS[number] | `expense:${string}` | `child:${string}`;
export type Adjustments = Partial<Record<FlexKey, number>>;
export interface FlexPlan {
  pay: Record<Earner, number>;
  changes: Adjustments;
  visible?: FlexKey[];
}
export interface FlexDial {
  key: FlexKey;
  label: string;
  group: string;
  isSaving: boolean;
  usual: number;
  amount: number;
  /** Monthly cash gained (or spent), after any change to income tax. */
  freed: number;
}

function dial(changes: Adjustments, key: FlexKey, label: string, usual: number, group: string, isSaving = false): FlexDial {
  const proposed = changes[key];
  const amount = proposed === undefined || !Number.isFinite(proposed) ? usual : Math.max(0, proposed);
  return { key, label, group, usual, amount, isSaving, freed: usual - amount };
}

// Preserve the original shortcut keys for older saves. Other items need both
// owner and item IDs because children can have identical cost categories.
export function livingDials(inputs: ScenarioInputs, changes: Adjustments): FlexDial[] {
  const builder = inputs.expense_builder;
  const scenario = builder?.mode === 'categories' ? getActiveExpenseScenario(builder) : undefined;
  if (!scenario) return [dial(changes, 'living', 'Living costs', inputs.living_expenses_monthly, 'Household')];
  const rows: FlexDial[] = [];
  if (scenario.shared_monthly !== undefined) {
    rows.push(dial(changes, 'living', 'Shared living costs', scenario.shared_monthly, 'Household'));
  } else {
    for (const bucket of scenario.buckets) {
      for (const item of bucket.items) {
        if (!item.enabled) continue;
        const key: FlexKey = item.id === 'travel_vacation' ? 'travel'
          : item.id === 'restaurants_bars' ? 'dining' : item.id === 'shopping' ? 'shopping'
          : `expense:${JSON.stringify([bucket.id, item.id])}`;
        const label = key === 'travel' ? 'Travel' : key === 'dining' ? 'Dining out' : item.label;
        rows.push(dial(changes, key, label || 'Other expense', item.amount_monthly, bucket.label));
      }
    }
  }
  for (const child of scenario.children ?? []) {
    if (!child.included) continue;
    for (const item of child.items) {
      if (!item.enabled || (item.id === 'daycare' && child.care === 'no_regular_care')) continue;
      const name = Object.hasOwn(CHILD_COST_LABELS, item.id) ? CHILD_COST_LABELS[item.id] : item.label;
      rows.push(dial(changes, `child:${JSON.stringify([child.id, item.id])}`,
        child.label + ' · ' + (name || 'Other expense'), item.amount_monthly, 'Children & care', item.id === 'education_savings'));
    }
  }
  return rows;
}

function replaceSalary(inputs: ScenarioInputs, earner: Earner, salary: number): ScenarioInputs {
  return earner === 1
    ? { ...inputs, earner1_wages_annual: salary }
    : { ...inputs, earner2_wages_annual: salary };
}

/** Search whole thousands directly so a salary that fits exactly never rounds up twice. */
function requiredSalary(inputs: ScenarioInputs, earner: Earner, cushion: number): number {
  const at = (thousands: number) => computeBudget(replaceSalary(inputs, earner, thousands * 1000), cushion);
  // Within each side of the payroll cap, the slope of take-home pay can only
  // decrease. An unusually high state tax override can even turn it negative.
  function firstFit(lo: number, hi: number): number {
    let best = Infinity;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      const budget = at(mid);
      if (budget.monthlyFits) {
        best = mid * 1000;
        hi = mid - 1;
      } else if (mid < hi && at(mid + 1).monthlyGap > budget.monthlyGap) {
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return best;
  }
  const cap = Math.floor(SS_WAGE_BASE / 1000);
  const first = firstFit(0, cap);
  return Number.isFinite(first) ? first : firstFit(cap + 1, 20_000);
}

export function computeFlexibility(inputs: ScenarioInputs, cushion: number, plan: FlexPlan) {
  const { pay, changes } = plan;
  const usual = computeBudget(inputs, cushion);
  const jobInputs = {
    ...inputs,
    earner1_wages_annual: Math.max(0, pay[1]),
    earner2_wages_annual: Math.max(0, pay[2]),
  };
  const job = computeBudget(jobInputs, cushion);
  const living = livingDials(inputs, changes);
  const livingChange = living.reduce((sum, item) => sum + item.freed, 0);
  const retirement = dial(changes, 'retirement', 'Pre-tax retirement', inputs.pre_tax_retirement_monthly, 'Savings', true);
  const savings = dial(changes, 'savings', 'After-tax savings', inputs.after_tax_retirement_monthly, 'Savings', true);

  const adjusted = computeBudget({
    ...jobInputs,
    // Detach the hypothetical total from the user's unchanged category editor.
    expense_builder: livingChange !== 0 ? undefined : inputs.expense_builder,
    living_expenses_monthly: Math.max(0, inputs.living_expenses_monthly - livingChange),
    pre_tax_retirement_monthly: retirement.amount,
    after_tax_retirement_monthly: savings.amount,
  }, cushion);
  retirement.freed = adjusted.spendable - job.spendable;
  // A rounded-up threshold must never imply an existing pay amount that fits is too low.
  function salaryBound(scenario: typeof job, earner: Earner) {
    const values = scenario.result.inputs;
    let salaryNeeded = requiredSalary(values, earner, cushion);
    if (scenario.monthlyFits) salaryNeeded = Math.min(salaryNeeded, values[`earner${earner}_wages_annual`]);
    const base = inputs[`earner${earner}_wages_annual`];
    if (base < salaryNeeded && computeBudget(replaceSalary(values, earner, base), cushion).monthlyFits) return base;
    return salaryNeeded;
  }
  // Each threshold holds the other earner at their what-if wage.
  function thresholds(scenario: typeof job): Record<Earner, number> {
    return { 1: salaryBound(scenario, 1), 2: salaryBound(scenario, 2) };
  }
  const jobSalaryNeeded = thresholds(job);
  const adjustedSalaryNeeded = livingChange || savings.freed || retirement.amount !== retirement.usual
    ? thresholds(adjusted)
    : { ...jobSalaryNeeded };

  const choices = [...living, retirement, savings];
  const byKey = new Map(choices.map(row => [row.key, row]));
  const changed = choices.filter(row => row.amount !== row.usual);
  const savingChange = changed.filter(row => row.isSaving).reduce((sum, row) => sum + row.amount - row.usual, 0);
  // Every active change must be visible, even after migrating an older budget.
  const visible = new Set([...(plan.visible ?? QUICK_KEYS), ...changed.map(row => row.key)]);
  const dials = [...visible].flatMap(key => byKey.get(key) ?? []);
  const payChanged = pay[1] !== inputs.earner1_wages_annual || pay[2] !== inputs.earner2_wages_annual;
  const spendingChanged = changed.some(row => !row.isSaving);
  const savingsChanged = changed.some(row => row.isSaving);
  const adjustmentLabel = [spendingChanged && 'spending', savingsChanged && 'savings'].filter(Boolean).join(' & ');
  const comparisons = [
    { title: 'Baseline', short: 'Baseline', budget: usual },
    ...(payChanged ? [{ title: 'Income change only', short: 'Income only', budget: job }] : []),
  ];
  if (adjustmentLabel) {
    let title = adjustmentLabel[0].toUpperCase() + adjustmentLabel.slice(1) + ' changes';
    if (payChanged) title = spendingChanged && savingsChanged ? 'Income, spending & savings' : 'Income + ' + adjustmentLabel + ' changes';
    comparisons.push({ title, short: 'What-if', budget: adjusted });
  }
  return {
    usual, job, adjusted, choices, dials, comparisons, payChanged, savingChange, changesCount: changed.length,
    adjustmentLabel,
    needed: Math.max(0, -job.monthlyGap),
    available: adjusted.result.surplus_monthly - job.result.surplus_monthly,
    margin: adjusted.monthlyGap,
    ceiling: Math.min(usual.monthlyCeiling, adjusted.monthlyCeiling),
    jobSalaryNeeded, adjustedSalaryNeeded,
  };
}

export type FlexResult = ReturnType<typeof computeFlexibility>;
