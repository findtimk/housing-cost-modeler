import type { GridConfig, ScenarioInputs } from './types.ts';
import { computeScenario } from './cashflowEngine.ts';
import { computeHousingCosts } from './housingEngine.ts';

export interface PurchasePlan {
  enabled: boolean;
  /** Distinguishes an entered $0 from the untouched default when the check is off. */
  cash_entered?: boolean;
  available_cash: number;
  closing_cost_pct: number;
  setup_cost: number;
  retained_reserves: number;
}

export const DEFAULT_PURCHASE_PLAN: PurchasePlan = {
  enabled: false,
  available_cash: 0,
  closing_cost_pct: 0.02,
  setup_cost: 0,
  retained_reserves: 0,
};

export function migratePurchasePlan(value: unknown): PurchasePlan {
  const saved = value && typeof value === 'object' ? value as Partial<PurchasePlan> : {};
  const plan = { ...DEFAULT_PURCHASE_PLAN };
  plan.enabled = saved.enabled === true;
  if (typeof saved.cash_entered === 'boolean') plan.cash_entered = saved.cash_entered;
  for (const key of ['available_cash', 'closing_cost_pct', 'setup_cost', 'retained_reserves'] as const) {
    const n = saved[key];
    if (typeof n === 'number' && Number.isFinite(n) && n >= 0) plan[key] = key === 'closing_cost_pct' ? Math.min(1, n) : n;
  }
  return plan;
}

/** Same fractional-down-payment, linear ownership-cost model as the scenario engine. */
export function computeBudget(inputs: ScenarioInputs, cushion: number, purchase: PurchasePlan = DEFAULT_PURCHASE_PLAN) {
  const result = computeScenario(inputs);
  const target = Math.max(0, cushion);
  const spendable = result.net_pay_monthly - inputs.pre_tax_retirement_monthly - inputs.other_pre_tax_deductions_annual / 12;
  const allowance = spendable - inputs.living_expenses_monthly - inputs.after_tax_retirement_monthly - target;
  const costPerDollar = computeHousingCosts(1, inputs.down_payment_pct, inputs.apr, inputs.term_years,
    inputs.property_tax_rate_annual, inputs.insurance_rate_annual, inputs.maintenance_rate_annual, 0).housing_total_monthly;
  const room = allowance - inputs.hoa_monthly;
  const monthlyCeiling = room < 0 ? 0 : costPerDollar > 0 ? Math.max(0, room / costPerDollar) : Infinity;
  const cashRoom = purchase.available_cash - purchase.setup_cost - purchase.retained_reserves;
  const cashPerDollar = inputs.down_payment_pct + purchase.closing_cost_pct;
  const cashCeiling = !purchase.enabled ? null : cashRoom < 0 ? 0 : cashPerDollar > 0 ? cashRoom / cashPerDollar : Infinity;
  const ceiling = Math.min(monthlyCeiling, cashCeiling ?? Infinity);
  const cashRequired = inputs.home_price * cashPerDollar + purchase.setup_cost + purchase.retained_reserves;
  const cashGap = purchase.enabled ? purchase.available_cash - cashRequired : null;
  const monthlyGap = result.surplus_monthly - target;
  return {
    result, spendable, allowance, monthlyCeiling, cashCeiling, ceiling,
    limitingFactor: cashCeiling !== null && cashCeiling < monthlyCeiling ? 'cash' as const : 'monthly' as const,
    cashRequired, cashGap, monthlyGap, costPer100K: costPerDollar * 100_000,
    monthlyFits: monthlyGap >= -0.005,
    cashFits: cashGap === null ? null : cashGap >= -0.005,
  };
}

export function validateGridConfig(config: GridConfig): string | null {
  if (Object.values(config).some(value => !Number.isFinite(value))) return 'Enter a valid number in every field.';
  if (config.income_step <= 0 || config.price_step <= 0 || !Number.isInteger(config.income_step) || !Number.isInteger(config.price_step)) return 'Use whole-dollar steps greater than zero.';
  if (config.income_min < 0 || config.price_min < 0 || config.surplus_threshold < 0) return 'Income, price, and cushion cannot be negative.';
  if (config.income_max < config.income_min || config.price_max < config.price_min) return 'Each maximum must be at least its minimum.';
  const rows = Math.floor((config.income_max - config.income_min) / config.income_step) + 1;
  const cols = Math.floor((config.price_max - config.price_min) / config.price_step) + 1;
  if (rows > 31 || cols > 31) return 'Use a larger step or a smaller range (up to 31 rows and 31 columns).';
  return null;
}

export function gridAroundBaseline(inputs: ScenarioInputs, cushion: number): GridConfig {
  const income = inputs.earner1_wages_annual + inputs.earner2_wages_annual;
  return {
    income_min: income - Math.min(4, Math.floor(income / 25_000)) * 25_000, income_max: income + 100_000, income_step: 25_000,
    price_min: inputs.home_price - Math.min(4, Math.floor(inputs.home_price / 50_000)) * 50_000, price_max: inputs.home_price + 200_000, price_step: 50_000,
    surplus_threshold: cushion,
  };
}
