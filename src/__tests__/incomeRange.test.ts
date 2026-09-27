import { describe, expect, it } from 'vitest';
import { createDefaultInputs } from '../components/InputPanel/defaults.ts';
import { computeIncomeRange, createIncomeRangeDraft, EMPTY_INCOME_RANGE, migrateIncomeRange, monthlyCashStatus, parseIncomeRangeDraft, validateIncomeRange } from '../engine/incomeRange.ts';
import { computeScenario } from '../engine/cashflowEngine.ts';
import { computeGrid } from '../engine/gridEngine.ts';
import { DEFAULT_PURCHASE_PLAN, gridAroundBaseline } from '../engine/planningEngine.ts';
import { splitIncome } from '../engine/incomeSplit.ts';

const inputs = createDefaultInputs();
const range = { dependable1: 180000, dependable2: 180000, lower1: 150000, lower2: 150000 };

describe('user-entered income scenarios', () => {
  it('does not invent a range for an existing user or mistake missing wages for zero', () => {
    expect(migrateIncomeRange(null)).toEqual(EMPTY_INCOME_RANGE);
    expect(computeIncomeRange(inputs, EMPTY_INCOME_RANGE, 2000, DEFAULT_PURCHASE_PLAN).cases).toBeNull();
    expect(parseIncomeRangeDraft(createIncomeRangeDraft(EMPTY_INCOME_RANGE), inputs).valid).toBe(false);
  });
  it('preserves saved wages and explicit zero through reload', () => {
    const saved = { ...range, lower1: 0, lower2: 0 };
    expect(migrateIncomeRange(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(parseIncomeRangeDraft(createIncomeRangeDraft(saved), inputs)).toMatchObject({ valid: true, range: saved });
  });
  it.each([NaN, Infinity, -1, '200000', 20000001])('rejects malformed persisted wages: %s', value => {
    expect(migrateIncomeRange({ ...range, dependable1: value })).toEqual({ ...range, dependable1: null });
  });
  it.each(['', ' ', '-1', 'NaN', 'Infinity', '1e5', '20000001', '100.2.3'])('keeps invalid draft %s from being applied', value => {
    expect(parseIncomeRangeDraft({ ...createIncomeRangeDraft(range), lower1: value }, inputs).valid).toBe(false);
  });
  it('accepts formatted dollars and never mutates the applied range when editing', () => {
    const draft = { ...createIncomeRangeDraft(range), lower1: ' 100,000.50 ' };
    expect(parseIncomeRangeDraft(draft, inputs).range.lower1).toBe(100000.5);
    expect(range.lower1).toBe(150000);
  });
  it('checks ordering for each earner, even when totals appear valid', () => {
    expect(validateIncomeRange({ dependable1: 210000, dependable2: 100000, lower1: 190000, lower2: 110000 }, inputs)).toHaveProperty('dependable1');
    expect(validateIncomeRange({ ...range, lower2: 190000 }, inputs)).toHaveProperty('lower2');
  });
  it('requires review after expected wages fall below a saved dependable amount without clamping it', () => {
    const result = computeIncomeRange({ ...inputs, earner1_wages_annual: 170000 }, range, 2000, DEFAULT_PURCHASE_PLAN);
    expect(result.cases).toBeNull();
    expect(range.dependable1).toBe(180000);
  });
  it('allows equal scenarios for fixed wages, and zero income', () => {
    const flat = { dependable1: 200000, dependable2: 200000, lower1: 200000, lower2: 200000 };
    const result = computeIncomeRange(inputs, flat, 2000, DEFAULT_PURCHASE_PLAN);
    expect(result.status).toBe('range');
    expect(new Set(result.cases!.map(item => item.budget.result.surplus_monthly)).size).toBe(1);
    expect(validateIncomeRange({ dependable1: 0, dependable2: 0, lower1: 0, lower2: 0 }, { ...inputs, earner1_wages_annual: 0, earner2_wages_annual: 0 })).toEqual({});
  });
});

describe('income resilience uses the existing budget and each earner’s wages', () => {
  it('leaves the expected budget unchanged and protects savings in every scenario', () => {
    const result = computeIncomeRange(inputs, range, 2000, DEFAULT_PURCHASE_PLAN);
    expect(result.cases![2].budget.result.surplus_monthly).toBeCloseTo(2916.20, 2);
    for (const scenario of result.cases!) {
      const output = scenario.budget.result;
      expect(output.inputs.living_expenses_monthly).toBe(9200);
      expect(output.inputs.pre_tax_retirement_monthly).toBe(4000);
      expect(output.surplus_monthly).toBeCloseTo(output.gross_monthly - output.tax.taxes_monthly - 4000 - 9200 - output.housing.housing_total_monthly, 8);
    }
  });
  it('models a one-earner drop without redistributing wages to the other earner', () => {
    const asymmetric = { dependable1: 200000, dependable2: 100000, lower1: 200000, lower2: 0 };
    const result = computeIncomeRange(inputs, asymmetric, 2000, DEFAULT_PURCHASE_PLAN);
    const lower = result.cases![0].budget.result;
    expect(lower.inputs.earner1_wages_annual).toBe(200000);
    expect(lower.inputs.earner2_wages_annual).toBe(0);
    expect(lower.surplus_monthly).toBe(computeScenario({ ...inputs, earner2_wages_annual: 0 }).surplus_monthly);
    expect(lower.tax.ss_tax_annual).not.toBe(computeScenario({ ...inputs, earner1_wages_annual: 100000, earner2_wages_annual: 100000 }).tax.ss_tax_annual);
  });
  it('distinguishes all four levels of dependence on income', () => {
    const base = computeIncomeRange(inputs, range, 0, DEFAULT_PURCHASE_PLAN);
    const surpluses = base.cases!.map(item => item.budget.result.surplus_monthly);
    // Lower the home price enough that all three cases have room for a cushion.
    const lowPrice = { ...inputs, home_price: 100000 };
    const room = computeIncomeRange(lowPrice, range, 0, DEFAULT_PURCHASE_PLAN).cases!.map(item => item.budget.result.surplus_monthly);
    expect(computeIncomeRange(lowPrice, range, room[0] - 1, DEFAULT_PURCHASE_PLAN).status).toBe('range');
    expect(computeIncomeRange(lowPrice, range, (room[0] + room[1]) / 2, DEFAULT_PURCHASE_PLAN).status).toBe('dependable');
    expect(computeIncomeRange(lowPrice, range, (room[1] + room[2]) / 2, DEFAULT_PURCHASE_PLAN).status).toBe('expected');
    expect(computeIncomeRange(inputs, range, surpluses[2] + 1, DEFAULT_PURCHASE_PLAN).status).toBe('short');
  });
  it('reports upfront-cash shortfalls separately from monthly resilience', () => {
    const flat = { dependable1: 200000, dependable2: 200000, lower1: 200000, lower2: 200000 };
    const result = computeIncomeRange(inputs, flat, 2000, { ...DEFAULT_PURCHASE_PLAN, enabled: true, available_cash: 0 });
    expect(result.status).toBe('range');
    expect(result.expected.cashFits).toBe(false);
  });
  it('recomputes every income case for a selected price without changing the inputs', () => {
    const original = computeIncomeRange(inputs, range, 2000, DEFAULT_PURCHASE_PLAN);
    const more = computeIncomeRange({ ...inputs, home_price: inputs.home_price + 100000 }, range, 2000, DEFAULT_PURCHASE_PLAN);
    more.cases!.forEach((scenario, index) => expect(original.cases![index].budget.result.surplus_monthly - scenario.budget.result.surplus_monthly).toBeCloseTo(original.expected.costPer100K, 8));
    expect(inputs.home_price).toBe(1400000);
  });
  it('matches the grid’s cushion threshold and breaks even only below that threshold', () => {
    const config = gridAroundBaseline(inputs, 2000);
    const grid = computeGrid(inputs, config);
    const col = grid.prices.indexOf(inputs.home_price);
    const result = computeIncomeRange(inputs, range, 2000, DEFAULT_PURCHASE_PLAN);
    expect(grid.cushion_incomes[col]).toBe(result.cushionIncome);
    expect(grid.break_even_incomes[col]).toBe(result.breakEvenIncome);
    expect(result.cushionIncome).toBeGreaterThan(result.breakEvenIncome);
    const surplusAt = (income: number) => {
      const [e1, e2] = splitIncome(income, inputs.earner1_wages_annual, inputs.earner2_wages_annual);
      return computeScenario({ ...inputs, earner1_wages_annual: e1, earner2_wages_annual: e2 }).surplus_monthly;
    };
    expect(surplusAt(result.cushionIncome)).toBeGreaterThanOrEqual(2000);
    expect(surplusAt(result.cushionIncome - 1000)).toBeLessThan(2000);
  });
  it('handles no cushion and unreachable income thresholds explicitly', () => {
    const result = computeIncomeRange(inputs, range, 0, DEFAULT_PURCHASE_PLAN);
    expect(result.cushionIncome).toBe(result.breakEvenIncome);
    const unreachable = computeIncomeRange({ ...inputs, living_expenses_monthly: 10000000 }, range, 2000, DEFAULT_PURCHASE_PLAN);
    expect(unreachable.cushionIncome).toBe(Infinity);
    expect(unreachable.breakEvenIncome).toBe(Infinity);
  });
});

describe('grid labels describe displayed dollars', () => {
  it('shows meaningful cushion margins for both small and large surpluses', () => {
    expect(monthlyCashStatus(709, 500)).toEqual({ amount: 709, gap: 209, state: 'above' });
    expect(monthlyCashStatus(5087, 500)).toEqual({ amount: 5087, gap: 4587, state: 'above' });
    expect(monthlyCashStatus(-774, 500).state).toBe('deficit');
    expect(monthlyCashStatus(249, 500).gap).toBe(-251);
  });
  it('does not label displayed zero as a deficit or display a zero-dollar gap as below cushion', () => {
    expect(monthlyCashStatus(-0.4, 500).state).toBe('below');
    expect(monthlyCashStatus(499.6, 500)).toEqual({ amount: 500, gap: 0, state: 'above' });
  });
});
