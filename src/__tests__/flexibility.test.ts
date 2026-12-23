import { describe, expect, it } from 'vitest';
import { createDefaultInputs } from '../engine/defaults.ts';
import { getActiveExpenseScenario, syncLivingExpensesFromBuilder } from '../engine/expenseBuilder.ts';
import { computeFlexibility, type FlexPlan } from '../engine/flexibility.ts';
import { computeBudget } from '../engine/planningEngine.ts';

// Synthetic category amounts for the $9,950/mo family-plan example.
function example() {
  const inputs = {
    ...createDefaultInputs(),
    home_price: 1_650_000, down_payment_pct: 0.25, apr: 0.068,
    earner1_wages_annual: 250_000, earner2_wages_annual: 200_000,
    pre_tax_retirement_monthly: 3000, after_tax_retirement_monthly: 1000,
  };
  const active = getActiveExpenseScenario(inputs.expense_builder)!;
  const rows = active.buckets.flatMap(bucket => bucket.items);
  rows.find(item => item.id === 'travel_vacation')!.amount_monthly = 1500;
  rows.find(item => item.id === 'restaurants_bars')!.amount_monthly = 850;
  rows.find(item => item.id === 'shopping')!.amount_monthly = 375;
  return syncLivingExpensesFromBuilder(inputs);
}

const plan: FlexPlan = { pay: { 1: 200_000, 2: 200_000 }, changes: { travel: 750, dining: 600 } };

describe('a home at both incomes', () => {
  it('reproduces the job change without counting spending cuts, savings or cushion twice', () => {
    const inputs = example();
    const before = structuredClone({ inputs, plan });
    const f = computeFlexibility(inputs, 500, plan);
    expect(f.usual.result.surplus_monthly).toBeCloseTo(2576.64, 2);
    expect(f.job.result.surplus_monthly).toBeCloseTo(-467.94, 2);
    expect(f.adjusted.result.surplus_monthly).toBeCloseTo(532.06, 2);
    expect(f.usual.ceiling).toBeCloseTo(1_947_821.44, 2);
    expect(f.job.ceiling).toBeCloseTo(1_511_182.58, 2);
    expect(f.ceiling).toBeCloseTo(1_654_597.56, 2);
    expect(f.ceiling).toBe(f.adjusted.monthlyCeiling);
    expect(f.available).toBe(1000);
    expect(f.needed).toBeCloseTo(967.94, 2);
    expect(f.margin).toBeCloseTo(32.06, 2);
    expect(f.jobSalaryNeeded).toEqual({ 1: 216_000, 2: 216_000 });
    expect(f.adjustedSalaryNeeded).toEqual({ 1: 200_000, 2: 200_000 });
    expect(f.adjusted.result.inputs).toMatchObject({
      living_expenses_monthly: 8950, pre_tax_retirement_monthly: 3000, after_tax_retirement_monthly: 1000,
    });
    expect(f.adjusted.cashFits).toBeNull();
    expect(f.dials.map(d => [d.key, d.amount, d.freed])).toEqual([
      ['travel', 750, 750], ['dining', 600, 250], ['shopping', 375, 0],
      ['retirement', 3000, 0], ['savings', 1000, 0],
    ]);
    expect({ inputs, plan }).toEqual(before);
  });

  it.each([
    [1_500_000, 0, 1078], [1_550_000, 271, 729], [1_600_000, 619, 381],
    [1_650_000, 968, 32], [1_750_000, 1665, -665], [1_950_000, 3060, -2060],
  ])('shows the cuts needed and remaining margin at %i', (price, needed, margin) => {
    const f = computeFlexibility({ ...example(), home_price: price }, 500, plan);
    expect(Math.round(f.needed)).toBe(needed);
    expect(Math.round(f.margin)).toBe(margin);
    expect(f.adjusted.monthlyFits).toBe(margin >= 0);
    expect(f.ceiling).toBeCloseTo(1_654_597.56, 2);
  });

  it('can fall below the cushion even if the new plan pays the bills', () => {
    const f = computeFlexibility(example(), 750, plan);
    expect(f.adjusted.result.surplus_monthly).toBeGreaterThan(0);
    expect(f.margin).toBeCloseTo(-217.94, 2);
    expect(f.adjustedSalaryNeeded).toEqual({ 1: 204_000, 2: 204_000 });
  });

  it('preserves an explicit pay cut larger than the initial illustration', () => {
    const f = computeFlexibility(example(), 500, { ...plan, pay: { 1: 190_000, 2: 200_000 } });
    expect(f.adjusted.result.surplus_monthly).toBeCloseTo(-76.86, 2);
    expect(f.margin).toBeCloseTo(-576.86, 2);
    expect(f.adjustedSalaryNeeded).toEqual({ 1: 200_000, 2: 210_000 });
  });

  it('lets usual pay set the limit when the new offer is higher', () => {
    const f = computeFlexibility(example(), 500, { ...plan, pay: { 1: 300_000, 2: 200_000 } });
    expect(f.ceiling).toBe(f.usual.ceiling);
    expect(f.adjusted.ceiling).toBeGreaterThan(f.usual.ceiling);
    expect(f.needed).toBe(0);
  });

  it('keeps payroll exemptions with each earner', () => {
    const inputs = { ...example(), earner2_pfml_exempt: true, earner2_wa_cares_exempt: true };
    const f = computeFlexibility(inputs, 500, { ...plan, pay: { 1: 250_000, 2: 150_000 } });
    expect(f.job).toEqual(computeBudget({ ...inputs, earner2_wages_annual: 150_000 }, 500));
    expect(f.job.result.tax.wa_cares_tax_annual).toBeCloseTo(250_000 * .0058, 6);
    expect(f.usual.result.tax.pfml_tax_annual).toBe(f.job.result.tax.pfml_tax_annual);
  });

  it.each([
    [500_000, 0], [0, 500_000], [0, 0], [250_000, 0],
    [300_000, 100_000], [100_000, 300_000], [225_111, 137_654],
  ])('applies independent wages of %i and %i and holds the other offer fixed in each search', (first, second) => {
    const inputs = { ...example(), earner1_pfml_exempt: true, earner2_wa_cares_exempt: true };
    const pay = { 1: first, 2: second };
    const f = computeFlexibility(inputs, 500, { ...plan, pay });
    const job = { ...inputs, earner1_wages_annual: first, earner2_wages_annual: second };
    const adjusted = { ...job, expense_builder: undefined, living_expenses_monthly: 8950 };
    expect(f.usual).toEqual(computeBudget(inputs, 500));
    expect(f.job).toEqual(computeBudget(job, 500));
    expect(f.adjusted).toEqual(computeBudget(adjusted, 500));
    expect(f.job.result.tax.wa_cares_tax_annual).toBeCloseTo(first * .0058, 6);
    for (const [scenario, needed] of [[job, f.jobSalaryNeeded], [adjusted, f.adjustedSalaryNeeded]] as const) {
      for (const i of [1, 2] as const) {
        const fits = (wage: number) => computeBudget({ ...scenario, [`earner${i}_wages_annual`]: wage }, 500).monthlyFits;
        expect(fits(needed[i])).toBe(true);
        if (needed[i] > 0) expect(fits(needed[i] - 1000)).toBe(false);
      }
    }
  });

  it('swaps the conditional thresholds when both wages are swapped and payroll rules match', () => {
    const inputs = example();
    const first = computeFlexibility(inputs, 500, { ...plan, pay: { 1: 500_000, 2: 0 } });
    const second = computeFlexibility(inputs, 500, { ...plan, pay: { 1: 0, 2: 500_000 } });
    expect(first.job.result.surplus_monthly).toBe(second.job.result.surplus_monthly);
    expect(first.jobSalaryNeeded[2]).toBe(0);
    expect(first.jobSalaryNeeded[1]).toBeGreaterThan(first.adjustedSalaryNeeded[1]);
    expect(second.jobSalaryNeeded).toEqual({ 1: 0, 2: first.jobSalaryNeeded[1] });
    expect(second.adjustedSalaryNeeded).toEqual({ 1: 0, 2: first.adjustedSalaryNeeded[1] });
  });
});

describe('protected spending and optional savings changes', () => {
  it('protects every dollar by default', () => {
    const f = computeFlexibility(example(), 500, { ...plan, changes: {} });
    expect(f.available).toBe(0);
    expect(f.job).toEqual(f.adjusted);
    expect(f.needed).toBeGreaterThan(0);
    expect(f.adjustedSalaryNeeded).toEqual(f.jobSalaryNeeded);
  });

  it('recomputes taxes on reduced retirement contributions, while after-tax savings release cash dollar for dollar', () => {
    const changes = { ...plan.changes, retirement: 2500, savings: 800 };
    const f = computeFlexibility(example(), 500, { ...plan, changes });
    expect(f.dials.find(d => d.key === 'retirement')?.freed).toBeCloseTo(380, 6);
    expect(f.dials.find(d => d.key === 'savings')?.freed).toBe(200);
    expect(f.available).toBeCloseTo(1580, 6);
    expect(f.dials.reduce((sum, d) => sum + d.freed, 0)).toBeCloseTo(f.available, 6);
    expect(f.adjusted.result.tax.taxes_annual - f.job.result.tax.taxes_annual).toBeCloseTo(1440, 6);
    expect(f.adjusted.result.tax.payroll_tax_annual).toBe(f.job.result.tax.payroll_tax_annual);
  });

  it('allows higher expenses and distinguishes explicit zero from missing or non-finite values', () => {
    const changes = { travel: 1700, dining: 0, savings: Infinity, retirement: NaN, shopping: -1 };
    const f = computeFlexibility(example(), 0, { ...plan, changes });
    expect(f.dials.map(d => d.amount)).toEqual([1700, 0, 0, 3000, 1000]);
    expect(f.available).toBeCloseTo(850 + 375 - 200, 6);
  });

  it('uses only active, enabled shared items and leaves education savings protected', () => {
    const inputs = example();
    const active = getActiveExpenseScenario(inputs.expense_builder)!;
    active.buckets.flatMap(b => b.items).find(item => item.id === 'travel_vacation')!.enabled = false;
    const f = computeFlexibility(syncLivingExpensesFromBuilder(inputs), 0, { ...plan, changes: { travel: 0, dining: 0, living: 0, savings: 0 } });
    expect(f.dials.some(d => d.key === 'travel')).toBe(false);
    expect(f.available).toBe(850 + 1000);
    expect(f.adjusted.result.living_expenses_monthly).toBe(9950 - 1500 - 850);
    inputs.expense_builder!.active_scenario_id = 'current';
    const current = computeFlexibility(syncLivingExpensesFromBuilder(inputs), 0, plan);
    expect(current.available).toBe((1050 - 750) + (675 - 600));
  });

  it('uses only the shared amount for a lump-sum snapshot, even if old buckets are still present', () => {
    const inputs = example();
    getActiveExpenseScenario(inputs.expense_builder)!.shared_monthly = 3500;
    const f = computeFlexibility(syncLivingExpensesFromBuilder(inputs), 0, { ...plan, changes: { ...plan.changes, living: 0 } });
    expect(f.dials.map(d => d.key)).toEqual(['living', 'retirement', 'savings']);
    expect(f.available).toBe(3500);
    expect(f.adjusted.result.living_expenses_monthly).toBe(4600);
  });

  it.each([true, false])('keeps manual spending separate from inactive categories (builder: %s)', withBuilder => {
    const inputs = example();
    if (withBuilder) inputs.expense_builder!.mode = 'manual';
    else inputs.expense_builder = undefined;
    inputs.living_expenses_monthly = 7000;
    const f = computeFlexibility(inputs, 0, { ...plan, changes: { ...plan.changes, living: 6500 } });
    expect(f.dials[0]).toMatchObject({ key: 'living', usual: 7000, amount: 6500, freed: 500 });
    expect(f.available).toBe(500);
  });
});

describe('custom monthly adjustments', () => {
  it('counts active childcare once per child, including an unpinned change, and skips inactive care', () => {
    const inputs = example();
    const children = getActiveExpenseScenario(inputs.expense_builder)!.children!;
    children.push({ ...structuredClone(children[0]), id: 'sibling', label: 'Child 2' });
    const read = (p: FlexPlan) => computeFlexibility(syncLivingExpensesFromBuilder(inputs), 500, p);
    const care = read(plan).choices.filter(row => row.label.includes('Regular childcare'));
    expect(care.map(row => row.usual)).toEqual([3500, 3500]);
    expect(care[0].key).not.toBe(care[1].key);
    const tested = { pay: plan.pay, visible: [care[1].key], changes: { [care[0].key]: 2000, [care[1].key]: 4100 } };
    expect(read(tested).dials.map(row => row.freed)).toEqual([-600, 1500]);
    expect(read(tested).available).toBeCloseTo(900);
    children[0].care = 'no_regular_care';
    expect(read(tested).available).toBeCloseTo(-600);
    children[1].included = false;
    expect(read(tested).dials).toEqual([]);
    expect(read(tested).available).toBe(0);
  });

  it('retains offsetting adjustments and tracks education savings as part of living costs', () => {
    const inputs = example();
    const pay = { 1: 250000, 2: 200000 };
    const f = computeFlexibility(inputs, 500, { pay, changes: {}, visible: [] });
    expect(f.comparisons).toHaveLength(1);
    expect(f.dials).toEqual([]);
    const education = f.choices.find(row => row.label.includes('Education savings'))!;
    const groceries = f.choices.find(row => row.label === 'Groceries')!;
    const changes = { [education.key]: education.usual - 100, [groceries.key]: groceries.usual + 100 };
    const adjusted = computeFlexibility(inputs, 500, { pay, changes, visible: [] });
    expect(adjusted.changesCount).toBe(2);
    expect(adjusted.savingChange).toBe(-100);
    expect(adjusted.available).toBe(0);
    expect(adjusted.comparisons.map(c => c.short)).toEqual(['Baseline', 'What-if']);
    expect(adjusted.dials).toHaveLength(2);
  });

  it('recalculates the tax benefit of increasing retirement without changing gross pay', () => {
    const f = computeFlexibility(example(), 500, { pay: plan.pay, changes: { retirement: 3500 } });
    expect(f.savingChange).toBe(500);
    expect(f.available).toBeCloseTo(-380);
    expect(f.adjusted.result.tax.taxes_annual - f.job.result.tax.taxes_annual).toBeCloseTo(-1440);
    expect(f.adjusted.result.tax.wages_annual).toBe(f.job.result.tax.wages_annual);
    expect(f.adjusted.monthlyCeiling).toBeLessThan(f.job.monthlyCeiling);
  });
});

describe('replacement salary and price boundaries', () => {
  it('checks price and pay boundaries across 250 reproducible mixed budgets', () => {
    // Fixed seed keeps a failure replayable, including loans with no interest.
    let seed = 20261220;
    const draw = (max: number) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor(seed / 2 ** 32 * (max + 1));
    };
    const defaults = example();
    for (let i = 0; i < 250; i++) {
      const cushion = draw(3000);
      const inputs = {
        ...defaults, state: ['WA', 'CA', 'TX'][i % 3],
        earner1_wages_annual: draw(550) * 1000, earner2_wages_annual: draw(450) * 1000,
        home_price: draw(3500) * 1000, term_years: [15, 20, 30][draw(2)],
        apr: i % 10 === 0 ? 0 : draw(1000) / 10000,
        down_payment_pct: draw(100) / 100, hoa_monthly: draw(1000),
        other_pre_tax_deductions_annual: draw(12000),
      };
      const result = computeFlexibility(inputs, cushion, {
        pay: { 1: draw(600) * 1000, 2: draw(600) * 1000 },
        changes: { travel: draw(3000), dining: draw(1700), retirement: draw(6000), savings: draw(2000) },
      });
      const name = 'budget ' + i;
      const { usual, job, adjusted } = result;
      expect(result.available, name).toBeCloseTo(result.dials.reduce((sum, d) => sum + d.freed, 0), 6);
      expect(result.ceiling, name).toBe(Math.min(usual.monthlyCeiling, adjusted.monthlyCeiling));
      for (const budget of [usual, job, adjusted]) {
        const price = Math.floor(budget.monthlyCeiling / 1000) * 1000;
        const evaluate = (home_price: number) => computeBudget({ ...budget.result.inputs, home_price }, cushion);
        if (price > 0) expect(evaluate(price).monthlyFits, name).toBe(true);
        // Compare raw dollars because the fit indicator tolerates half a cent of noise.
        expect(evaluate(price + 1000).monthlyGap, name).toBeLessThan(0);
      }
      for (const [budget, thresholds] of [[job, result.jobSalaryNeeded], [adjusted, result.adjustedSalaryNeeded]] as const) {
        for (const earner of [1, 2] as const) {
          const threshold = thresholds[earner];
          const fits = (pay: number) => computeBudget({ ...budget.result.inputs, [`earner${earner}_wages_annual`]: pay }, cushion).monthlyFits;
          expect(fits(threshold), name).toBe(true);
          if (threshold > 0) expect(fits(threshold - 1000), name).toBe(false);
        }
      }
    }
  });

  it('never asks for a raise when actual pay between two salary steps already fits', () => {
    const inputs = { ...example(), earner1_wages_annual: 221_325 };
    const target = computeBudget(inputs, 0).result.surplus_monthly;
    for (const salary of [200_000, 221_325]) {
      const f = computeFlexibility(inputs, target, { pay: { 1: salary, 2: 200_000 }, changes: {} });
      expect(f.usual.monthlyFits).toBe(true);
      expect(f.adjustedSalaryNeeded[1]).toBe(221_325);
    }
  });

  it.each([1, 2] as const)('checks both thresholds against adjacent $1,000 salaries for earner %i', earner => {
    const inputs = { ...example(), other_pre_tax_deductions_annual: 5000 };
    const key = earner === 1 ? 'earner1_wages_annual' : 'earner2_wages_annual';
    const f = computeFlexibility(inputs, 750, { ...plan, changes: { ...plan.changes, retirement: 2500 } });
    for (const [scenario, thresholds] of [[f.job, f.jobSalaryNeeded], [f.adjusted, f.adjustedSalaryNeeded]] as const) {
      const minimum = thresholds[earner];
      const fits = (salary: number) => computeBudget({ ...scenario.result.inputs, [key]: salary }, 750).monthlyFits;
      expect(minimum % 1000).toBe(0);
      expect(fits(minimum)).toBe(true);
      expect(fits(minimum - 1000)).toBe(false);
    }
  });

  it.each([0, 184_000, 185_000, 250_000, 20_000_000])('finds an exact boundary at %i with no extra rounding', salary => {
    const inputs = { ...example(), home_price: 0, living_expenses_monthly: 0, expense_builder: undefined };
    const target = computeBudget({ ...inputs, earner1_wages_annual: salary }, 0).result.surplus_monthly;
    expect(computeFlexibility(inputs, target, plan).jobSalaryNeeded).toEqual({ 1: salary, 2: salary });
  });

  it('returns infinity when no salary up to $20M works', () => {
    const f = computeFlexibility({ ...example(), hoa_monthly: 20_000_000 }, 500, plan);
    expect(f.jobSalaryNeeded).toEqual({ 1: Infinity, 2: Infinity });
    expect(f.adjustedSalaryNeeded).toEqual({ 1: Infinity, 2: Infinity });
    expect(f.ceiling).toBe(0);
  });

  it('finds a feasible offer even if a high state override turns the top of the salary range negative', () => {
    const inputs = {
      ...example(), home_price: 0, earner2_wages_annual: 0, state_effective_rate_override: .7,
      pre_tax_retirement_monthly: 0, after_tax_retirement_monthly: 0, living_expenses_monthly: 0, expense_builder: undefined,
    };
    const f = computeFlexibility(inputs, 1800, { ...plan, pay: { 1: 200_000, 2: 0 } });
    expect(f.jobSalaryNeeded[1]).toBeGreaterThan(185_000);
    expect(f.jobSalaryNeeded[1]).toBeLessThan(350_000);
    const fits = (salary: number) => computeBudget({ ...inputs, earner1_wages_annual: salary }, 1800).monthlyFits;
    expect(fits(f.jobSalaryNeeded[1])).toBe(true);
    expect(fits(f.jobSalaryNeeded[1] - 1000)).toBe(false);
    expect(fits(20_000_000)).toBe(false);
  });

  it.each([{ apr: 0 }, { down_payment_pct: 1 }, { down_payment_pct: .1, hoa_monthly: 350 }])('keeps the target at the limiting price for %j', patch => {
    const inputs = { ...example(), ...patch };
    const f = computeFlexibility(inputs, 500, plan);
    expect(computeFlexibility({ ...inputs, home_price: f.ceiling }, 500, plan).margin).toBeCloseTo(0, 6);
    expect(computeFlexibility({ ...inputs, home_price: f.ceiling + 1000 }, 500, plan).margin).toBeLessThan(0);
  });

  it('uses the existing unbounded price convention when no cost varies with price', () => {
    const f = computeFlexibility({ ...example(), down_payment_pct: 1, property_tax_rate_annual: 0,
      maintenance_rate_annual: 0, insurance_rate_annual: 0 }, 500, plan);
    expect(f.ceiling).toBe(Infinity);
    expect(f.margin).toBeGreaterThan(0);
  });
});
