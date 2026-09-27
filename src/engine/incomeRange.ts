import type { ScenarioInputs } from './types.ts';
import { computeBudget, type PurchasePlan } from './planningEngine.ts';
import { computeBreakEvenIncome } from './cashflowEngine.ts';

export const INCOME_RANGE_FIELDS = ['dependable1', 'lower1', 'dependable2', 'lower2'] as const;
export type IncomeRangeField = typeof INCOME_RANGE_FIELDS[number];
export type IncomeRange = Record<IncomeRangeField, number | null>;
export type IncomeRangeDraft = Record<IncomeRangeField, string>;
export const EMPTY_INCOME_RANGE: IncomeRange = { dependable1: null, dependable2: null, lower1: null, lower2: null };
const MAX_INCOME = 20_000_000;

export function migrateIncomeRange(value: unknown): IncomeRange {
  const saved = value && typeof value === 'object' ? value as Partial<IncomeRange> : {};
  const result = { ...EMPTY_INCOME_RANGE };
  for (const key of INCOME_RANGE_FIELDS) {
    const n = saved[key];
    if (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= MAX_INCOME) result[key] = n;
  }
  return result;
}

export function createIncomeRangeDraft(range: IncomeRange): IncomeRangeDraft {
  return Object.fromEntries(INCOME_RANGE_FIELDS.map(key => [key, range[key]?.toString() ?? ''])) as IncomeRangeDraft;
}

export function validateIncomeRange(range: IncomeRange, inputs: ScenarioInputs) {
  const errors: Partial<Record<IncomeRangeField, string>> = {};
  for (const key of INCOME_RANGE_FIELDS) {
    const n = range[key];
    if (n === null || !Number.isFinite(n) || n < 0 || n > MAX_INCOME) errors[key] = 'Enter annual wages from $0 to $20M. Use 0 for no wages.';
  }
  for (const [dependable, lower, expected] of [
    ['dependable1', 'lower1', inputs.earner1_wages_annual],
    ['dependable2', 'lower2', inputs.earner2_wages_annual],
  ] as const) {
    if (!errors[dependable] && range[dependable]! > expected) errors[dependable] = 'Dependable wages must be at or below this earner’s expected wages.';
    if (!errors[lower] && !errors[dependable] && range[lower]! > range[dependable]!) errors[lower] = 'Lower-income wages must be at or below this earner’s dependable wages.';
  }
  return errors;
}

export function parseIncomeRangeDraft(draft: IncomeRangeDraft, inputs: ScenarioInputs) {
  const range = { ...EMPTY_INCOME_RANGE };
  for (const key of INCOME_RANGE_FIELDS) {
    const raw = draft[key].replace(/,/g, '').trim();
    if (/^\d+(\.\d+)?$/.test(raw)) range[key] = Number(raw);
  }
  const errors = validateIncomeRange(range, inputs);
  return { range, errors, valid: Object.keys(errors).length === 0 };
}

/** Whole-dollar display and status use the same rounding, including near zero. */
export function monthlyCashStatus(surplus: number, cushion: number) {
  const amount = Math.round(surplus);
  const gap = amount - Math.round(Math.max(0, cushion));
  return { amount, gap, state: amount < 0 ? 'deficit' as const : gap < 0 ? 'below' as const : 'above' as const };
}

/** All cases use the existing cash-flow engine with actual per-earner wages. */
export function computeIncomeRange(inputs: ScenarioInputs, range: IncomeRange, cushion: number, purchase: PurchasePlan) {
  const expected = computeBudget(inputs, cushion, purchase);
  const housing = expected.result.housing.housing_total_monthly;
  const thresholds = {
    cushionIncome: computeBreakEvenIncome(inputs, housing, cushion),
    breakEvenIncome: computeBreakEvenIncome(inputs, housing),
  };
  if (Object.keys(validateIncomeRange(range, inputs)).length) return { ...thresholds, cases: null, status: null, expected };
  const cases = [
    { key: 'lower', label: 'Lower-income year', e1: range.lower1!, e2: range.lower2! },
    { key: 'dependable', label: 'Dependable income', e1: range.dependable1!, e2: range.dependable2! },
    { key: 'expected', label: 'Expected income', e1: inputs.earner1_wages_annual, e2: inputs.earner2_wages_annual },
  ].map(scenario => ({ ...scenario, income: scenario.e1 + scenario.e2,
    budget: computeBudget({ ...inputs, earner1_wages_annual: scenario.e1, earner2_wages_annual: scenario.e2 }, cushion, purchase),
  }));
  const status: 'range' | 'dependable' | 'expected' | 'short' = cases[0].budget.monthlyFits ? 'range' : cases[1].budget.monthlyFits ? 'dependable' : cases[2].budget.monthlyFits ? 'expected' : 'short';
  return { ...thresholds, cases, status, expected };
}
