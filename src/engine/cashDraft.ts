import type { PurchasePlan } from './planningEngine.ts';

/** Strings keep an unfinished field distinct from an intentionally entered zero. */
export interface CashDraft {
  availableCash: string;
  closingCostPercent: string;
  setupCost: string;
  retainedReserves: string;
}

export type CashDraftErrors = Partial<Record<keyof CashDraft, string>>;

const labels: Record<keyof CashDraft, string> = {
  availableCash: 'available cash',
  closingCostPercent: 'closing costs',
  setupCost: 'moving, repairs, and setup',
  retainedReserves: 'cash to keep after buying',
};

export function createCashDraft(plan: PurchasePlan): CashDraft {
  const cashWasEntered = plan.enabled || plan.cash_entered === true || plan.available_cash > 0;
  return {
    availableCash: cashWasEntered ? String(plan.available_cash) : '',
    closingCostPercent: String(Number((plan.closing_cost_pct * 100).toPrecision(12))),
    setupCost: String(plan.setup_cost),
    retainedReserves: String(plan.retained_reserves),
  };
}

/** Accept plain decimals or correctly grouped dollar amounts, never NaN or infinity. */
function readAmount(raw: string): number | null {
  const value = raw.trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?$|^\.\d+$/.test(value)) return null;
  const parsed = Number(value.replace(/,/g, ''));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function validateCashDraft(draft: CashDraft): CashDraftErrors {
  const errors: CashDraftErrors = {};
  for (const key of Object.keys(labels) as (keyof CashDraft)[]) {
    const amount = readAmount(draft[key]);
    if (amount === null) errors[key] = `Enter ${labels[key]} as zero or a positive amount.`;
    else if (key === 'closingCostPercent' && amount > 100) errors[key] = 'Use a percentage between 0 and 100.';
  }
  return errors;
}

/** A new applied value is only created after every draft field is valid. */
export function applyCashDraft(draft: CashDraft): PurchasePlan | null {
  if (Object.keys(validateCashDraft(draft)).length) return null;
  return {
    enabled: true,
    cash_entered: true,
    available_cash: readAmount(draft.availableCash)!,
    closing_cost_pct: readAmount(draft.closingCostPercent)! / 100,
    setup_cost: readAmount(draft.setupCost)!,
    retained_reserves: readAmount(draft.retainedReserves)!,
  };
}

/** Turning off the check preserves the applied values, including an explicit zero. */
export function disableCashCheck(plan: PurchasePlan): PurchasePlan {
  return { ...plan, enabled: false, ...(plan.enabled ? { cash_entered: true } : {}) };
}

export function previewCashDraft(draft: CashDraft, homePrice: number, downPaymentPct: number) {
  if (!Number.isFinite(homePrice) || homePrice < 0 || !Number.isFinite(downPaymentPct) || downPaymentPct < 0 || downPaymentPct > 1) return null;
  const errors = validateCashDraft(draft);
  if (errors.closingCostPercent || errors.setupCost || errors.retainedReserves) return null;
  const downPayment = homePrice * downPaymentPct;
  const closingCosts = homePrice * readAmount(draft.closingCostPercent)! / 100;
  const setup = readAmount(draft.setupCost)!;
  const reserves = readAmount(draft.retainedReserves)!;
  const totalRequired = downPayment + closingCosts + setup + reserves;
  if (!Number.isFinite(totalRequired)) return null;
  const available = readAmount(draft.availableCash);
  return { downPayment, closingCosts, setup, reserves, totalRequired, cashGap: available === null ? null : available - totalRequired };
}
