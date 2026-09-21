import { describe, expect, it } from 'vitest';
import { applyCashDraft, createCashDraft, disableCashCheck, previewCashDraft, validateCashDraft, type CashDraft } from '../engine/cashDraft.ts';
import { computeBudget, DEFAULT_PURCHASE_PLAN, migratePurchasePlan } from '../engine/planningEngine.ts';
import { createDefaultInputs } from '../components/InputPanel/defaults.ts';

const complete: CashDraft = { availableCash: '500000', closingCostPercent: '2', setupCost: '10000', retainedReserves: '60000' };

describe('cash entry drafts do not change the applied budget', () => {
  it('starts untouched available cash blank, without turning the check on', () => {
    const plan = Object.freeze({ ...DEFAULT_PURCHASE_PLAN });
    const draft = createCashDraft(plan);
    expect(draft).toEqual({ availableCash: '', closingCostPercent: '2', setupCost: '0', retainedReserves: '0' });
    expect(applyCashDraft(draft)).toBeNull();
    expect(plan.enabled).toBe(false);
  });

  it('keeps editing and previewing local until explicitly applied', () => {
    const plan = Object.freeze({ ...DEFAULT_PURCHASE_PLAN, available_cash: 700000 });
    const original = { ...plan };
    const before = computeBudget(createDefaultInputs(), 2000, plan);
    const draft = createCashDraft(plan);
    draft.availableCash = '1000';
    draft.retainedReserves = '50000';
    previewCashDraft(draft, 1400000, 0.3);
    expect(plan).toEqual(original);
    expect(computeBudget(createDefaultInputs(), 2000, plan).ceiling).toBe(before.ceiling);
    const applied = applyCashDraft(draft)!;
    expect(applied.enabled).toBe(true);
    expect(computeBudget(createDefaultInputs(), 2000, applied).ceiling).toBe(0);
    expect(plan).toEqual(original);
  });

  it('restores an enabled legacy zero balance as an intentional value', () => {
    expect(createCashDraft({ ...DEFAULT_PURCHASE_PLAN, enabled: true }).availableCash).toBe('0');
  });

  it('restores previously saved cash even when its check is disabled', () => {
    expect(createCashDraft({ ...DEFAULT_PURCHASE_PLAN, available_cash: 123456 }).availableCash).toBe('123456');
  });

  it('preserves explicitly entered zero after disabling and reloading', () => {
    const applied = applyCashDraft({ ...complete, availableCash: '0' })!;
    const disabled = disableCashCheck(applied);
    const reloaded = migratePurchasePlan(JSON.parse(JSON.stringify(disabled)));
    expect(disabled).toEqual({ ...applied, enabled: false });
    expect(reloaded.cash_entered).toBe(true);
    expect(createCashDraft(reloaded).availableCash).toBe('0');
    expect(applied.enabled).toBe(true);
  });

  it('turning off an existing legacy check remembers its values without losing zero', () => {
    const old = { ...DEFAULT_PURCHASE_PLAN, enabled: true, retained_reserves: 40000 };
    const disabled = disableCashCheck(old);
    expect(disabled).toEqual({ ...old, enabled: false, cash_entered: true });
    expect(createCashDraft(disabled).availableCash).toBe('0');
    expect(old.enabled).toBe(true);
  });

  it('does not inject optional metadata when migrating or disabling untouched defaults', () => {
    expect(migratePurchasePlan(DEFAULT_PURCHASE_PLAN)).toEqual(DEFAULT_PURCHASE_PLAN);
    expect(disableCashCheck(DEFAULT_PURCHASE_PLAN)).toEqual(DEFAULT_PURCHASE_PLAN);
    expect(migratePurchasePlan({ ...DEFAULT_PURCHASE_PLAN, cash_entered: false }).cash_entered).toBe(false);
    expect(migratePurchasePlan({ ...DEFAULT_PURCHASE_PLAN, cash_entered: 'yes' })).toEqual(DEFAULT_PURCHASE_PLAN);
  });
});

describe('explicit cash application validates all fields', () => {
  it('converts percent input into a fraction, preserving exact dollar amounts', () => {
    expect(applyCashDraft({ ...complete, closingCostPercent: '2.375', availableCash: '500,000.50' })).toEqual({
      enabled: true, cash_entered: true, available_cash: 500000.5, closing_cost_pct: 0.02375, setup_cost: 10000, retained_reserves: 60000,
    });
  });

  it.each(['', ' ', '-1', 'NaN', 'Infinity', '1e309', '0x10', '5,00'])('rejects invalid amount %j without creating an applied value', value => {
    for (const field of Object.keys(complete) as (keyof CashDraft)[]) {
      const draft = { ...complete, [field]: value };
      expect(validateCashDraft(draft)[field]).toBeDefined();
      expect(applyCashDraft(draft)).toBeNull();
    }
  });

  it('treats zero as a legitimate entry in every field', () => {
    const zero = { availableCash: '0', closingCostPercent: '0', setupCost: '0', retainedReserves: '0' };
    expect(validateCashDraft(zero)).toEqual({});
    expect(applyCashDraft(zero)).toEqual({ enabled: true, cash_entered: true, available_cash: 0, closing_cost_pct: 0, setup_cost: 0, retained_reserves: 0 });
  });

  it('permits the 100% boundary but rejects a larger closing-cost percentage', () => {
    expect(applyCashDraft({ ...complete, closingCostPercent: '100' })?.closing_cost_pct).toBe(1);
    expect(applyCashDraft({ ...complete, closingCostPercent: '100.01' })).toBeNull();
  });

  it('avoids floating-point artifacts in displayed percent drafts', () => {
    expect(createCashDraft({ ...DEFAULT_PURCHASE_PLAN, closing_cost_pct: 0.02375 }).closingCostPercent).toBe('2.375');
  });
});

describe('draft cash preview protects reserves separately from purchase spending', () => {
  it('shows a $518K requirement at a $1.4M home with 30% down', () => {
    expect(previewCashDraft(complete, 1400000, 0.3)).toEqual({
      downPayment: 420000, closingCosts: 28000, setup: 10000, reserves: 60000, totalRequired: 518000, cashGap: -18000,
    });
  });

  it('matches the applied engine and keeps reserves counted exactly once', () => {
    const draft = { ...complete, availableCash: '550000' };
    const preview = previewCashDraft(draft, 1400000, 0.3)!;
    const budget = computeBudget(createDefaultInputs(), 2000, applyCashDraft(draft)!);
    expect(preview.totalRequired).toBe(budget.cashRequired);
    expect(preview.cashGap).toBe(budget.cashGap);
    expect(preview.cashGap).toBe(32000);
    const withoutReserves = previewCashDraft({ ...draft, retainedReserves: '0' }, 1400000, 0.3)!;
    expect(withoutReserves.cashGap! - preview.cashGap!).toBe(60000);
  });

  it('can preview required cash before an available balance is entered', () => {
    const draft = { ...complete, availableCash: '' };
    expect(previewCashDraft(draft, 1400000, 0.3)?.totalRequired).toBe(518000);
    expect(previewCashDraft(draft, 1400000, 0.3)?.cashGap).toBeNull();
    expect(applyCashDraft(draft)).toBeNull();
  });

  it('does not show a misleading total while cost fields are unfinished', () => {
    expect(previewCashDraft({ ...complete, setupCost: '' }, 1400000, 0.3)).toBeNull();
    expect(previewCashDraft({ ...complete, closingCostPercent: '101' }, 1400000, 0.3)).toBeNull();
  });

  it.each([[NaN, 0.3], [Infinity, 0.3], [-1, 0.3], [1400000, NaN], [1400000, -0.1], [1400000, 1.1]])('rejects invalid price/down-payment inputs %j', (price, down) => {
    expect(previewCashDraft(complete, price, down)).toBeNull();
  });
});
