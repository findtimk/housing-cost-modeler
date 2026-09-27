import type { ScenarioInputs } from './types.ts';
import { computeScenario } from './cashflowEngine.ts';
import { splitIncome } from './incomeSplit.ts';

export function inputsAtIncome(inputs: ScenarioInputs, income: number, price: number): ScenarioInputs {
  const [earner1, earner2] = splitIncome(income, inputs.earner1_wages_annual, inputs.earner2_wages_annual);
  return { ...inputs, earner1_wages_annual: earner1, earner2_wages_annual: earner2, home_price: price };
}

/** Sample the budget engine itself; include the exact selected income in the curve. */
export function computeIncomeCurve(inputs: ScenarioInputs, price: number, min: number, max: number, selected: number) {
  const lo = Math.max(0, Math.min(min, max, selected));
  const hi = Math.max(lo, min, max, selected);
  const incomes = new Set([lo, hi, selected]);
  if (hi > lo) for (let i = 1; i < 64; i++) incomes.add(lo + (hi - lo) * i / 64);
  return [...incomes].sort((a, b) => a - b).map(income => ({ income,
    surplus: computeScenario(inputsAtIncome(inputs, income, price)).surplus_monthly,
  }));
}

/** A stable, signed dollar scale shared by the whole visible matrix. */
export function cashScale(values: number[]) {
  const min = Math.min(0, ...values), max = Math.max(0, ...values);
  const magnitude = Math.max(Math.abs(min), max);
  return { min, max, magnitude };
}

export function cashTint(value: number, magnitude: number) {
  const strength = magnitude > 0 ? Math.min(1, Math.abs(value) / magnitude) * 26 : 0;
  return `color-mix(in srgb, ${value < 0 ? '#b45d48' : '#16786b'} ${strength}%, white)`;
}

export function curveDomain(values: number[], cushion: number) {
  const min = Math.min(0, cushion, ...values), max = Math.max(0, cushion, ...values);
  const padding = Math.max(100, (max - min) * 0.14);
  return [min - padding, max + padding] as const;
}
