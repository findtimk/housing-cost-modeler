import { describe, expect, it } from 'vitest';
import { createDefaultInputs } from '../components/InputPanel/defaults.ts';
import { computeGrid } from '../engine/gridEngine.ts';
import { computeScenario } from '../engine/cashflowEngine.ts';
import { gridAroundBaseline } from '../engine/planningEngine.ts';
import { cashScale, cashTint, computeIncomeCurve, curveDomain, inputsAtIncome } from '../engine/exploreEngine.ts';
import { fmtSignedCurrency } from '../components/shared/formatters.ts';

const inputs = createDefaultInputs();

describe('a continuous income view of the same budget', () => {
  it('matches every income row in the matrix without changing the entered savings', () => {
    const grid = computeGrid(inputs, gridAroundBaseline(inputs, 2000));
    const col = grid.prices.indexOf(inputs.home_price);
    for (const row of grid.cells) {
      const point = computeIncomeCurve(inputs, inputs.home_price, 300000, 500000, row[col].income).find(p => p.income === row[col].income)!;
      expect(point.surplus).toBeCloseTo(row[col].surplus_monthly, 8);
    }
    expect(inputs.pre_tax_retirement_monthly).toBe(4000);
  });
  it('evaluates an arbitrary selected income exactly, with unequal earner proportions and deductions', () => {
    const unequal = { ...inputs, earner1_wages_annual: 300000, earner2_wages_annual: 100000, other_pre_tax_deductions_annual: 12000, after_tax_retirement_monthly: 1000 };
    const curve = computeIncomeCurve(unequal, 1500000, 300000, 500000, 423123);
    expect(curve.find(p => p.income === 423123)?.surplus).toBeCloseTo(computeScenario({ ...unequal, home_price: 1500000, earner1_wages_annual: 423123 * 0.75, earner2_wages_annual: 423123 * 0.25 }).surplus_monthly, 8);
    expect(curve[0].income).toBe(300000);
    expect(curve.at(-1)?.income).toBe(500000);
  });
  it('keeps a selected point visible when it lies outside the configured range', () => {
    expect(computeIncomeCurve(inputs, 1400000, 300000, 500000, 550000).at(-1)?.income).toBe(550000);
    expect(computeIncomeCurve(inputs, 1400000, 300000, 500000, 200000)[0].income).toBe(200000);
  });
  it('handles a single-income range without NaN or duplicate points', () => {
    const curve = computeIncomeCurve(inputs, 1400000, 400000, 400000, 400000);
    expect(curve).toHaveLength(1);
    expect(curve[0].surplus).toBeCloseTo(2916.20, 2);
  });
  it('includes zero income and handles the default split when both earners are zero', () => {
    const zero = { ...inputs, earner1_wages_annual: 0, earner2_wages_annual: 0 };
    const curve = computeIncomeCurve(zero, 1400000, 0, 100000, 0);
    expect(curve[0].income).toBe(0);
    expect(curve.every(p => Number.isFinite(p.surplus))).toBe(true);
    const next = inputsAtIncome(zero, 100000, 1400000);
    expect(next.earner1_wages_annual).toBe(50000);
    expect(next.earner2_wages_annual).toBe(50000);
  });
  it('uses the selected home price without mutating the shared budget', () => {
    const before = JSON.stringify(inputs);
    const lower = computeIncomeCurve(inputs, 1300000, 300000, 500000, 400000);
    const higher = computeIncomeCurve(inputs, 1500000, 300000, 500000, 400000);
    expect(higher.find(p => p.income === 400000)!.surplus).toBeLessThan(lower.find(p => p.income === 400000)!.surplus);
    expect(JSON.stringify(inputs)).toBe(before);
  });
  it('pads the plotted domain around both reference lines and all calculated values', () => {
    for (const [values, cushion] of [[[3000, 7000], 2000], [[-3000, -1000], 2000], [[0], 0], [[1, 2], 100000]] as const) {
      const [low, high] = curveDomain([...values], cushion);
      expect(low).toBeLessThan(Math.min(0, cushion, ...values));
      expect(high).toBeGreaterThan(Math.max(0, cushion, ...values));
    }
  });
});

describe('cash-flow shading conveys magnitude without a cushion cliff', () => {
  it('shares one scale across the matrix and handles all-zero values', () => {
    expect(cashScale([-774, 709, 2231])).toEqual({ min: -774, max: 2231, magnitude: 2231 });
    expect(cashScale([0, 0])).toEqual({ min: 0, max: 0, magnitude: 0 });
    expect(cashTint(0, 0)).toContain('0%');
  });
  it('keeps a zero reference for wholly positive or negative matrices', () => {
    expect(cashScale([709, 2231]).min).toBe(0);
    expect(cashScale([-774, -2232]).max).toBe(0);
  });
  it('has continuous shading at zero and the same scale on both sides of the cushion', () => {
    const strength = (value: number) => Number(cashTint(value, 10000).match(/ ([\d.]+)%/)![1]);
    expect(strength(-0.01)).toBeCloseTo(0, 4);
    expect(strength(0.01)).toBeCloseTo(0, 4);
    expect(strength(2001) - strength(1999)).toBeCloseTo(0.0052, 8);
    expect(strength(-5000)).toBe(strength(5000));
  });
  it('shows one signed amount with no negative zero', () => {
    expect([2231, -774, 0, -0.1, 0.1].map(fmtSignedCurrency)).toEqual(['+$2,231', '−$774', '$0', '$0', '$0']);
  });
});
