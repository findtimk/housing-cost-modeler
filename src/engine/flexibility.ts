import { getActiveExpenseScenario } from './expenseBuilder.ts';
import { computeBudget } from './planningEngine.ts';
import { SS_WAGE_BASE } from './taxConstants2026.ts';
import type { ScenarioInputs } from './types.ts';

export type Earner = 1 | 2;
export type FlexKey = 'travel' | 'dining' | 'shopping' | 'retirement' | 'savings' | 'living';
/** A missing minimum keeps the full usual amount, even when that amount changes. */
export type Floors = Partial<Record<FlexKey, number>>;
export interface FlexPlan {
  /** Independent annual wages for the two earners in the what-if budget. */
  pay: Record<Earner, number>;
  floors: Floors;
}
export interface FlexDial {
  key: FlexKey;
  label: string;
  usual: number;
  minimum: number;
  /** Monthly cash gained, after any change to income tax. */
  freed: number;
}

const VARIABLE_ITEMS = [
  ['travel', 'Travel', 'travel_vacation'],
  ['dining', 'Dining out', 'restaurants_bars'],
  ['shopping', 'Shopping', 'shopping'],
] as const;

function dial(floors: Floors, key: FlexKey, label: string, usual: number): FlexDial {
  const floor = floors[key];
  const minimum = floor === undefined || !Number.isFinite(floor)
    ? usual
    : Math.min(usual, Math.max(0, floor));
  return { key, label, usual, minimum, freed: usual - minimum };
}

export function livingDials(inputs: ScenarioInputs, floors: Floors): FlexDial[] {
  const builder = inputs.expense_builder;
  const scenario = builder?.mode === 'categories' ? getActiveExpenseScenario(builder) : undefined;
  if (!scenario) return [dial(floors, 'living', 'Living costs', inputs.living_expenses_monthly)];
  if (scenario.shared_monthly !== undefined) {
    return [dial(floors, 'living', 'Shared living costs', scenario.shared_monthly)];
  }

  // Never include child expenses, even for a legacy snapshot with a child bucket.
  const items = scenario.buckets.filter(b => b.id !== 'child_family').flatMap(b => b.items);
  return VARIABLE_ITEMS.flatMap(([key, label, id]) => {
    const item = items.find(row => row.id === id && row.enabled);
    return item ? [dial(floors, key, label, item.amount_monthly)] : [];
  });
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
  const { pay, floors } = plan;
  const usual = computeBudget(inputs, cushion);
  const jobInputs = {
    ...inputs,
    earner1_wages_annual: Math.max(0, pay[1]),
    earner2_wages_annual: Math.max(0, pay[2]),
  };
  const job = computeBudget(jobInputs, cushion);
  const living = livingDials(inputs, floors);
  const livingCut = living.reduce((sum, item) => sum + item.freed, 0);
  const retirement = dial(floors, 'retirement', 'Pre-tax retirement', inputs.pre_tax_retirement_monthly);
  const savings = dial(floors, 'savings', 'After-tax savings', inputs.after_tax_retirement_monthly);

  const adjusted = computeBudget({
    ...jobInputs,
    // Detach the hypothetical total from the user's unchanged category editor.
    expense_builder: livingCut > 0 ? undefined : inputs.expense_builder,
    living_expenses_monthly: Math.max(0, inputs.living_expenses_monthly - livingCut),
    pre_tax_retirement_monthly: retirement.minimum,
    after_tax_retirement_monthly: savings.minimum,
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
  const adjustedSalaryNeeded = livingCut || savings.freed || retirement.minimum !== retirement.usual
    ? thresholds(adjusted)
    : { ...jobSalaryNeeded };

  return {
    usual, job, adjusted, dials: [...living, retirement, savings],
    needed: Math.max(0, -job.monthlyGap),
    available: adjusted.result.surplus_monthly - job.result.surplus_monthly,
    margin: adjusted.monthlyGap,
    ceiling: Math.min(usual.monthlyCeiling, adjusted.monthlyCeiling),
    jobSalaryNeeded, adjustedSalaryNeeded,
  };
}

export type FlexResult = ReturnType<typeof computeFlexibility>;
