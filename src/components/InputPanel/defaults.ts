import type { ExpenseBuilderState, ScenarioInputs } from '../../engine/types.ts';
import {
  createDefaultExpenseBuilder,
  ensureExpenseBuilder,
  syncLivingExpensesFromBuilder,
} from '../../engine/expenseBuilder.ts';
import { normalizeFamilyInputs } from '../../engine/familyPlanning.ts';
import { CHILD_CARE, CHILD_STAGES } from '../../engine/familyCosts.ts';

export const DEFAULT_INPUTS: ScenarioInputs = {
  filing_status: 'MFJ',
  state: 'WA',
  earner1_wages_annual: 200_000,
  earner2_wages_annual: 200_000,
  earner1_pfml_exempt: false,
  earner2_pfml_exempt: false,
  earner1_wa_cares_exempt: false,
  earner2_wa_cares_exempt: false,
  pre_tax_retirement_monthly: 4_000,
  after_tax_retirement_monthly: 0,
  living_expenses_monthly: 9_200,
  expense_builder: createDefaultExpenseBuilder('categories', 'with_child', 9_500),
  other_pre_tax_deductions_annual: 0,

  home_price: 1_400_000,
  down_payment_pct: 0.30,
  apr: 0.065,
  term_years: 30,
  property_tax_rate_annual: 0.01,
  insurance_rate_annual: 0.005,
  maintenance_rate_annual: 0.01,
  hoa_monthly: 0,
};

export function createDefaultInputs(): ScenarioInputs {
  return syncLivingExpensesFromBuilder({
    ...DEFAULT_INPUTS,
    expense_builder: createDefaultExpenseBuilder('categories', 'with_child', 9_500),
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isExpenseBuilder(value: unknown): value is ExpenseBuilderState {
  const validItems = (items: unknown) => Array.isArray(items) && items.every(item => isRecord(item) &&
    typeof item.id === 'string' && typeof item.label === 'string' && typeof item.enabled === 'boolean' &&
    typeof item.amount_monthly === 'number' && Number.isFinite(item.amount_monthly) && item.amount_monthly >= 0);
  return isRecord(value) && (value.mode === 'manual' || value.mode === 'categories') &&
    Array.isArray(value.scenarios) && value.scenarios.length > 0 && value.scenarios.every(scenario =>
      isRecord(scenario) && typeof scenario.id === 'string' && typeof scenario.label === 'string' &&
      (scenario.shared_monthly === undefined || (typeof scenario.shared_monthly === 'number' && Number.isFinite(scenario.shared_monthly) && scenario.shared_monthly >= 0)) &&
      (scenario.children === undefined || (Array.isArray(scenario.children) && scenario.children.every(child =>
        isRecord(child) && typeof child.id === 'string' && typeof child.label === 'string' &&
        typeof child.included === 'boolean' && typeof child.reviewed === 'boolean' &&
        typeof child.stage === 'string' && Object.hasOwn(CHILD_STAGES, child.stage) &&
        typeof child.care === 'string' && Object.hasOwn(CHILD_CARE, child.care) && validItems(child.items)))) &&
      Array.isArray(scenario.buckets) && scenario.buckets.every(bucket =>
        isRecord(bucket) && typeof bucket.id === 'string' && typeof bucket.label === 'string' &&
        validItems(bucket.items)));
}

/**
 * Merge saved (possibly legacy) inputs with defaults.
 * Legacy blobs stored a single combined `hhi_annual`; map it to earner 1
 * (with earner 2 at zero) so previous results carry over as closely as possible.
 */
export function migrateInputs(saved: unknown): ScenarioInputs {
  const savedObj =
    saved && typeof saved === 'object' ? (saved as Record<string, unknown>) : {};
  const defaults = createDefaultInputs();
  const merged = { ...defaults, ...savedObj } as ScenarioInputs &
    Record<string, unknown>;

  if (
    typeof savedObj.hhi_annual === 'number' &&
    savedObj.earner1_wages_annual === undefined
  ) {
    merged.earner1_wages_annual = savedObj.hhi_annual;
    merged.earner2_wages_annual = 0;
  }
  delete merged.hhi_annual;

  // Repair invalid stored scalars without replacing valid user-entered assumptions.
  for (const [key, fallback] of Object.entries(defaults)) {
    if (typeof fallback === 'number') {
      const value = merged[key];
      merged[key] = typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : fallback;
    }
    if (typeof fallback === 'boolean' && typeof merged[key] !== 'boolean') merged[key] = fallback;
  }
  for (const key of ['down_payment_pct', 'apr', 'property_tax_rate_annual', 'insurance_rate_annual', 'maintenance_rate_annual'] as const) {
    merged[key] = Math.min(1, merged[key]);
  }
  merged.term_years = Math.max(1, Math.min(50, Math.round(merged.term_years)));
  if (merged.filing_status !== 'MFJ' && merged.filing_status !== 'SINGLE') merged.filing_status = 'MFJ';
  if (typeof merged.state !== 'string') merged.state = 'WA';
  if (typeof merged.state_effective_rate_override !== 'number' || !Number.isFinite(merged.state_effective_rate_override)) {
    delete merged.state_effective_rate_override;
  } else merged.state_effective_rate_override = Math.max(0, Math.min(1, merged.state_effective_rate_override));
  const legacyManual = savedObj.expense_builder == null && typeof savedObj.living_expenses_monthly === 'number';
  const invalidBuilder = merged.expense_builder != null && !isExpenseBuilder(merged.expense_builder);
  if (legacyManual || invalidBuilder) merged.expense_builder = undefined;
  const recovered = ensureExpenseBuilder(merged as ScenarioInputs, legacyManual || invalidBuilder);
  return normalizeFamilyInputs(recovered);
}

export const DEFAULT_GRID_CONFIG = {
  income_min: 100_000,
  income_max: 600_000,
  income_step: 50_000,
  price_min: 1_000_000,
  price_max: 1_500_000,
  price_step: 100_000,
  surplus_threshold: 2_000,
};
