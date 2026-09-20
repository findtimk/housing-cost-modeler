import { describe, expect, it } from 'vitest';
import { createDefaultInputs, migrateInputs } from '../components/InputPanel/defaults.ts';
import { computeScenario, computeBreakEvenIncome } from '../engine/cashflowEngine.ts';
import { computeBudget, DEFAULT_PURCHASE_PLAN, gridAroundBaseline, migratePurchasePlan, validateGridConfig } from '../engine/planningEngine.ts';
import { computeGrid } from '../engine/gridEngine.ts';
import { fmtCompactCurrency, fmtRate } from '../components/shared/formatters.ts';
import { splitIncome } from '../engine/incomeSplit.ts';

const inputs = createDefaultInputs();
const cash = { ...DEFAULT_PURCHASE_PLAN, enabled: true, available_cash: 500_000, retained_reserves: 60_000, setup_cost: 10_000 };

describe('a budget that protects the entered plan', () => {
  it('reproduces an independently reviewed default budget', () => {
    const b = computeBudget(inputs, 2000);
    expect(b.ceiling).toBeCloseTo(1540784.49, 2);
    expect(b.result.surplus_monthly).toBeCloseTo(2916.20, 2);
    expect(b.allowance).toBeCloseTo(10027.13, 2);
    expect(b.cashFits).toBeNull();
  });
  it('meets the cushion exactly at the price boundary and fails above it', () => {
    const b = computeBudget(inputs, 3000);
    expect(computeScenario({ ...inputs, home_price: b.ceiling }).surplus_monthly).toBeCloseTo(3000, 6);
    expect(computeBudget({ ...inputs, home_price: b.ceiling + 1000 }, 3000).monthlyFits).toBe(false);
  });
  it('retirement, other savings, living costs, and cushion all reduce price capacity', () => {
    const base = computeBudget(inputs, 2000).ceiling;
    for (const key of ['pre_tax_retirement_monthly', 'after_tax_retirement_monthly', 'living_expenses_monthly'] as const) {
      expect(computeBudget({ ...inputs, [key]: inputs[key] + 1000 }, 2000).ceiling).toBeLessThan(base);
    }
    expect(computeBudget(inputs, 3000).ceiling).toBeLessThan(base);
  });
  it('counts pre-tax contributions before take-home and after-tax savings after it', () => {
    const b = computeBudget({ ...inputs, other_pre_tax_deductions_annual: 12000, after_tax_retirement_monthly: 1000 }, 2000);
    expect(b.spendable).toBeCloseTo(b.result.gross_monthly - b.result.tax.taxes_monthly - 4000 - 1000, 8);
    expect(b.allowance + 9200 + 1000 + 2000).toBeCloseTo(b.spendable, 8);
  });
  it('lower baseline income lowers the budget without replacing the earner amounts', () => {
    const lower = { ...inputs, earner1_wages_annual: 180000 };
    expect(computeBudget(lower, 2000).ceiling).toBeLessThan(computeBudget(inputs, 2000).ceiling);
    expect(lower.earner1_wages_annual + lower.earner2_wages_annual).toBe(380000);
  });
  it('reports zero capacity when existing priorities already exceed income', () => {
    const b = computeBudget({ ...inputs, earner1_wages_annual: 0, earner2_wages_annual: 0 }, 2000);
    expect(b.ceiling).toBe(0);
    expect(b.allowance).toBeLessThan(0);
  });
  it('handles zero interest and all-cash purchases', () => {
    for (const patch of [{ apr: 0 }, { down_payment_pct: 1 }]) {
      const i = { ...inputs, ...patch };
      const b = computeBudget(i, 2000);
      expect(Number.isFinite(b.ceiling)).toBe(true);
      expect(computeScenario({ ...i, home_price: b.ceiling }).surplus_monthly).toBeCloseTo(2000, 6);
    }
  });
  it('represents a cost-free model without NaN or a fake price ceiling', () => {
    const b = computeBudget({ ...inputs, down_payment_pct: 1, property_tax_rate_annual: 0, insurance_rate_annual: 0, maintenance_rate_annual: 0 }, 2000);
    expect(b.ceiling).toBe(Infinity);
    expect(b.costPer100K).toBe(0);
  });
  it('includes fixed HOA costs in the boundary', () => {
    const i = { ...inputs, hoa_monthly: 800 };
    const b = computeBudget(i, 2000);
    expect(computeScenario({ ...i, home_price: b.ceiling }).surplus_monthly).toBeCloseTo(2000, 6);
  });
});

describe('cash at purchase is an independent constraint', () => {
  it('preserves setup costs and reserves before calculating the price ceiling', () => {
    const b = computeBudget(inputs, 2000, cash);
    expect(b.cashCeiling).toBeCloseTo((500000 - 60000 - 10000) / 0.32, 8);
    expect(b.ceiling).toBe(b.cashCeiling);
    expect(b.limitingFactor).toBe('cash');
    expect(b.monthlyFits).toBe(true);
    expect(b.cashFits).toBe(false);
    expect(b.cashGap).toBe(-18000);
  });
  it('fits both constraints at the combined ceiling', () => {
    const b = computeBudget(inputs, 2000, cash);
    const boundary = computeBudget({ ...inputs, home_price: b.ceiling }, 2000, cash);
    expect(boundary.monthlyFits).toBe(true);
    expect(boundary.cashFits).toBe(true);
    expect(computeBudget({ ...inputs, home_price: b.ceiling + 1000 }, 2000, cash).cashFits).toBe(false);
  });
  it('more cash cannot increase the price above monthly capacity', () => {
    const b = computeBudget(inputs, 2000, { ...cash, available_cash: 2000000 });
    expect(b.ceiling).toBe(b.monthlyCeiling);
    expect(b.limitingFactor).toBe('monthly');
  });
  it('more reserves reduce capacity and insufficient fixed cash produces zero', () => {
    expect(computeBudget(inputs, 2000, { ...cash, retained_reserves: 90000 }).ceiling).toBeLessThan(computeBudget(inputs, 2000, cash).ceiling);
    expect(computeBudget(inputs, 2000, { ...cash, available_cash: 5000 }).ceiling).toBe(0);
  });
  it('disabling the cash check preserves its inputs and reports unknown feasibility', () => {
    const b = computeBudget(inputs, 2000, { ...cash, enabled: false });
    expect(b.cashFits).toBeNull();
    expect(b.cashCeiling).toBeNull();
    expect(b.ceiling).toBe(b.monthlyCeiling);
    expect(cash.retained_reserves).toBe(60000);
  });
});

describe('deduction and target regressions', () => {
  it('a $1K monthly cash payroll deduction costs $760 after the modeled tax saving', () => {
    const base = computeScenario(inputs);
    const next = computeScenario({ ...inputs, other_pre_tax_deductions_annual: 12000 });
    expect(base.tax.taxes_monthly - next.tax.taxes_monthly).toBeCloseTo(240, 8);
    expect(next.surplus_monthly - base.surplus_monthly).toBeCloseTo(-760, 8);
  });
  it('grid, detail, and solver agree when both deductions and a cushion are present', () => {
    const i = { ...inputs, other_pre_tax_deductions_annual: 12000 };
    const config = gridAroundBaseline(i, 2000);
    const grid = computeGrid(i, config);
    const row = grid.incomes.indexOf(400000), col = grid.prices.indexOf(1400000);
    expect(grid.cells[row][col].surplus_monthly).toBeCloseTo(computeScenario(i).surplus_monthly, 8);
    const housing = computeScenario(i).housing.housing_total_monthly;
    const required = computeBreakEvenIncome(i, housing, 2000);
    const at = (income: number) => {
      const [e1, e2] = splitIncome(income, i.earner1_wages_annual, i.earner2_wages_annual);
      return computeScenario({ ...i, earner1_wages_annual: e1, earner2_wages_annual: e2 }).surplus_monthly;
    };
    expect(at(required)).toBeGreaterThanOrEqual(2000);
    expect(at(required - 1000)).toBeLessThan(2000);
    expect(required).toBeGreaterThan(computeBreakEvenIncome(i, housing));
  });
  it('earner proportions produce the same results in every grid cell and scenario', () => {
    const i = { ...inputs, earner1_wages_annual: 300000, earner2_wages_annual: 100000 };
    const grid = computeGrid(i, gridAroundBaseline(i, 2000));
    for (const row of grid.cells) for (const cell of row) {
      const [e1, e2] = splitIncome(cell.income, 300000, 100000);
      expect(cell.surplus_monthly).toBeCloseTo(computeScenario({ ...i, earner1_wages_annual: e1, earner2_wages_annual: e2, home_price: cell.price }).surplus_monthly, 8);
    }
  });
});

describe('saved plans and safe exploration', () => {
  it('retains existing income, expenses, and savings when adding new planning features', () => {
    const saved = { ...inputs, earner1_wages_annual: 321000, after_tax_retirement_monthly: 2100 };
    expect(migrateInputs(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(migratePurchasePlan(null)).toEqual(DEFAULT_PURCHASE_PLAN);
    expect(migratePurchasePlan(JSON.parse(JSON.stringify(cash)))).toEqual(cash);
  });
  it('rejects invalid saved cash values', () => {
    expect(migratePurchasePlan({ enabled: true, available_cash: -1, setup_cost: 'bad', closing_cost_pct: Infinity })).toEqual({ ...DEFAULT_PURCHASE_PLAN, enabled: true });
  });
  it('centers the grid on exact user income and price', () => {
    const i = { ...inputs, earner1_wages_annual: 223000, home_price: 1475000 };
    const grid = computeGrid(i, gridAroundBaseline(i, 2345));
    expect(grid.incomes).toContain(423000);
    expect(grid.prices).toContain(1475000);
  });
  it.each([
    { income_step: 0 }, { price_step: -100 }, { income_max: -1 }, { price_max: 1 },
    { income_step: NaN }, { income_step: 1 }, { price_max: Infinity },
  ])('rejects unsafe grid ranges %j', patch => {
    const config = { ...gridAroundBaseline(inputs, 2000), ...patch };
    expect(validateGridConfig(config)).not.toBeNull();
    expect(() => computeGrid(inputs, config)).toThrow();
  });
});

describe('readable, exact grid coordinates', () => {
  it('keeps adjacent $50K price columns distinct', () => {
    expect([1250000, 1300000, 1350000, 1400000, 1450000].map(fmtCompactCurrency)).toEqual(['$1.25M', '$1.3M', '$1.35M', '$1.4M', '$1.45M']);
  });
  it('includes a low-income baseline without introducing negative rows', () => {
    const i = { ...inputs, earner1_wages_annual: 55000, earner2_wages_annual: 0, home_price: 175000 };
    const grid = computeGrid(i, gridAroundBaseline(i, 2000));
    expect(grid.incomes).toContain(55000);
    expect(grid.prices).toContain(175000);
    expect(Math.min(...grid.incomes)).toBeGreaterThanOrEqual(0);
    expect(Math.min(...grid.prices)).toBeGreaterThanOrEqual(0);
  });
});

describe('legacy and damaged saved-input recovery', () => {
  it('keeps a pre-builder manual expense amount instead of replacing it with categories', () => {
    const migrated = migrateInputs({ hhi_annual: 450000, living_expenses_monthly: 8888 });
    expect(migrated.living_expenses_monthly).toBe(8888);
    expect(migrated.expense_builder?.mode).toBe('manual');
  });
  it('recovers malformed scalar and category data without crashing or losing the manual total', () => {
    const migrated = migrateInputs({ earner1_wages_annual: 'bad', term_years: 0, apr: Infinity, living_expenses_monthly: 8888, expense_builder: { scenarios: null } });
    expect(migrated.earner1_wages_annual).toBe(200000);
    expect(migrated.term_years).toBe(1);
    expect(migrated.apr).toBe(0.065);
    expect(migrated.living_expenses_monthly).toBe(8888);
    expect(Number.isFinite(computeBudget(migrated, 2000).ceiling)).toBe(true);
  });
});

it('keeps lender rate increments visible in assumption summaries', () => {
  expect(fmtRate(0.06375)).toBe('6.375%');
  expect(fmtRate(0.065)).toBe('6.5%');
});
