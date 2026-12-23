import { describe, expect, it, vi } from 'vitest';
import { createDefaultInputs, DEFAULT_GRID_CONFIG } from '../engine/defaults.ts';
import { normalizeFamilyInputs, startFamilyPlans } from '../engine/familyPlanning.ts';
import { computeFlexibility } from '../engine/flexibility.ts';
import { computeBudget } from '../engine/planningEngine.ts';
import { applyWorkspaceInputs, createWorkspace, planScope, loadWorkspace, saveWorkspace, type Workspace } from '../engine/workspace.ts';

const key = 'home-affordability-workspace-v4';
const previousKey = 'home-affordability-workspace-v2';
const legacy = 'home-affordability-inputs';
const grid = 'home-affordability-grid-config';
const range = 'home-affordability-income-range';
const status = 'home-affordability-input-review';
const purchase = 'home-affordability-purchase-plan';

function memory(initial: Record<string, unknown> = {}) {
  const values = new Map(Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]));
  const getItem = vi.fn((k: string) => values.get(k) ?? null);
  const setItem = vi.fn((k: string, v: string) => { values.set(k, v); });
  return { values, getItem, setItem };
}

function results(plan: Workspace) {
  const { inputs, cushion, pay, changesByScenario } = plan;
  return computeFlexibility(inputs, cushion, { pay, changes: changesByScenario[planScope(inputs)] ?? {} });
}

describe('workspace storage and rollback', () => {
  it('starts with a labelled, independent example and does not persist on load', () => {
    const storage = memory();
    const first = loadWorkspace(storage);
    expect(first).toMatchObject({
      version: 4, pay: { 1: 175_000, 2: 225_000 }, cushion: 500, example: true,
      inputs: {
        earner1_wages_annual: 225_000, earner2_wages_annual: 225_000,
        pre_tax_retirement_monthly: 3_000, after_tax_retirement_monthly: 1_000,
        home_price: 1_650_000, apr: 0.068, down_payment_pct: 0.25, living_expenses_monthly: 9_200,
      },
      changesByScenario: {}, visibleByScenario: {},
    });
    expect(results(first).available).toBe(0);
    first.changesByScenario[planScope(first.inputs)] = { travel: 0 };
    first.inputs.expense_builder!.scenarios[0].label = 'Changed';
    expect(loadWorkspace(storage)).toEqual(createWorkspace());
    expect(loadWorkspace(storage)).not.toEqual(first);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('keeps v3 pay and cuts, ignoring stale minimums above usual without changing the old save', () => {
    const oldKey = 'home-affordability-workspace-v3';
    const old = { version: 3, inputs: createWorkspace().inputs, pay: { 1: 500000, 2: 0 },
      floorsByScenario: { 'plan:with_child': { travel: 600, shopping: 900 } }, cushion: 500, example: false };
    const storage = memory({ [oldKey]: old });
    const plan = loadWorkspace(storage);
    expect(plan.pay).toEqual(old.pay);
    expect(plan.changesByScenario).toEqual({ 'plan:with_child': { travel: 600 } });
    saveWorkspace(storage, plan);
    expect(storage.values.get(oldKey)).toBe(JSON.stringify(old));
    expect(loadWorkspace(storage)).toEqual(plan);
  });

  it('writes only one v4 key and never consults old settings when v4 is valid', () => {
    const storage = memory({
      [legacy]: createDefaultInputs(), [status]: 'reviewed', [grid]: { surplus_threshold: 1_234 },
      [purchase]: { enabled: true, available_cash: 1 }, [range]: { lower1: 23 },
    });
    const previous = new Map(storage.values);
    const plan = loadWorkspace(storage);
    expect(storage.getItem).not.toHaveBeenCalledWith(purchase);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(plan.inputs).toEqual(createDefaultInputs());
    expect(plan.cushion).toBe(1_234);
    expect(plan.example).toBe(false);
    expect(plan.changesByScenario).toEqual({});
    expect(plan).not.toHaveProperty('purchasePlan');
    expect(results(plan).available).toBe(0);
    expect(results(plan).usual.cashFits).toBeNull();
    plan.inputs.home_price += 102_000;
    plan.pay = { 1: 120_000, 2: 0 };
    plan.cushion = 0;
    plan.changesByScenario = {
      'plan:with_child': { dining: 0, travel: 205.50, shopping: 900 },
      'plan:current': { retirement: 1_500, savings: 0 }, manual: { living: 3_500 },
    };
    saveWorkspace(storage, plan);
    expect(storage.setItem).toHaveBeenCalledExactlyOnceWith(key, JSON.stringify(plan));
    storage.getItem.mockClear();
    expect(loadWorkspace(storage)).toEqual(plan);
    expect(storage.getItem).toHaveBeenCalledExactlyOnceWith(key);
    for (const [k, value] of previous) expect(storage.values.get(k)).toBe(value);
  });

  it('keeps manual, current, future, and custom minimums separate', () => {
    const inputs = createDefaultInputs();
    const builder = inputs.expense_builder!;
    const scopes = ['current', 'with_child', 'manual', '__proto__'].map(id =>
      planScope({ ...inputs, expense_builder: { ...builder, active_scenario_id: id } }));
    expect(scopes).toEqual(['plan:current', 'plan:with_child', 'plan:manual', 'plan:__proto__']);
    expect(planScope({ ...inputs, expense_builder: { ...builder, mode: 'manual' } })).toBe('manual');
    expect(planScope({ ...inputs, expense_builder: undefined })).toBe('manual');
  });

  it('reports storage access and quota errors to the caller', () => {
    expect(() => loadWorkspace({ getItem() { throw new Error('blocked'); } })).toThrow('blocked');
    expect(() => saveWorkspace({ setItem() { throw new Error('full'); } }, createWorkspace())).toThrow('full');
  });
});

describe('saved budget and expense edits', () => {
  it('treats identical normalized drafts as a no-op and marks changed inputs as personal', () => {
    const plan = createWorkspace();
    const copy = normalizeFamilyInputs(structuredClone(plan.inputs));
    expect(applyWorkspaceInputs(plan, copy)).toBe(plan);
    copy.expense_builder!.source = 'user_edited';
    expect(applyWorkspaceInputs(plan, copy)).toBe(plan);
    const changed = applyWorkspaceInputs(plan, { ...copy, apr: 0.07 });
    expect(changed.example).toBe(false);
    expect(applyWorkspaceInputs(changed, normalizeFamilyInputs(changed.inputs))).toBe(changed);
    expect(plan.example).toBe(true);
  });

  it.each([
    { 1: 175_000, 2: 225_000 }, { 1: 0, 2: 300_000 }, { 1: 250_000, 2: 0 },
  ])('keeps both absolute what-if salaries %j independent of baseline changes', pay => {
    const plan = { ...createWorkspace(), pay };
    const changed = applyWorkspaceInputs(plan, {
      ...plan.inputs, earner1_wages_annual: 300_000, earner2_wages_annual: 0,
    });
    expect(changed.pay).toEqual(pay);
    expect(results(changed).job.result.inputs).toMatchObject({
      earner1_wages_annual: pay[1], earner2_wages_annual: pay[2],
    });
  });

  it('removes stale minimums from all edited plans and protects later increases', () => {
    const plan = createWorkspace();
    plan.changesByScenario['plan:with_child'] = { travel: 600, dining: 475 };
    plan.changesByScenario['plan:current'] = { travel: 0, dining: 300 };
    plan.changesByScenario['plan:custom'] = { travel: 900 };
    const draft = structuredClone(plan.inputs);
    const [today, family] = draft.expense_builder!.scenarios;
    today.buckets[0].items[0].enabled = false;
    today.buckets[1].items[0].amount_monthly = 299;
    family.buckets[0].items[0].amount_monthly = 600;
    family.buckets[1].items[0].amount_monthly = 500;
    const saved = applyWorkspaceInputs(plan, normalizeFamilyInputs(draft));
    expect(saved.changesByScenario).toEqual({
      'plan:current': {}, 'plan:with_child': { dining: 475 }, 'plan:custom': { travel: 900 },
    });
    expect(results(saved).available).toBeCloseTo(25);
    expect(plan.changesByScenario['plan:current']).toEqual({ travel: 0, dining: 300 });
    expect(plan.changesByScenario['plan:with_child']).toEqual({ travel: 600, dining: 475 });
    const restored = applyWorkspaceInputs(saved, plan.inputs);
    expect(results(restored).available).toBeCloseTo(200);
    expect(restored.changesByScenario['plan:current']).toEqual({});
  });

  it('preserves absolute and zero minimums on positive amounts and leaves untouched plans alone', () => {
    const plan = createWorkspace();
    plan.changesByScenario['plan:with_child'] = { travel: 600, dining: 475 };
    plan.changesByScenario['plan:current'] = { travel: 900 };
    plan.changesByScenario['plan:with_child'].shopping = 0;
    const draft = structuredClone(plan.inputs);
    const family = draft.expense_builder!.scenarios[1];
    family.buckets[0].items[0].amount_monthly = 799;
    family.buckets.flatMap(b => b.items).find(item => item.id === 'shopping')!.amount_monthly = 1;
    const saved = applyWorkspaceInputs(plan, normalizeFamilyInputs(draft));
    expect(saved.changesByScenario).toEqual(plan.changesByScenario);
    expect(saved.changesByScenario['plan:current']).toBe(plan.changesByScenario['plan:current']);
    expect(results(saved).available).toBeCloseTo(400);
  });

  it('applies shared savings edits across plans without changing unrelated expenses', () => {
    const plan = createWorkspace();
    plan.changesByScenario = {
      'plan:current': { retirement: 2_000, savings: 0, dining: 300 },
      'plan:with_child': { retirement: 1_500, savings: 300, shopping: 0 },
    };
    const saved = applyWorkspaceInputs(plan, {
      ...plan.inputs, pre_tax_retirement_monthly: 2_000, after_tax_retirement_monthly: 0,
    });
    expect(saved.changesByScenario).toEqual({
      'plan:current': { dining: 300 },
      'plan:with_child': { retirement: 1_500, shopping: 0 },
    });
  });

  it('uses the manual or shared amount, excluding child costs, for living minimums', () => {
    const plan = loadWorkspace(memory({ [legacy]: { living_expenses_monthly: 4_000 } }));
    plan.changesByScenario.manual = { living: 3_500 };
    const manual = applyWorkspaceInputs(plan, { ...plan.inputs, living_expenses_monthly: 3_500 });
    expect(manual.changesByScenario.manual).toEqual({});
    const shared = applyWorkspaceInputs(plan, startFamilyPlans(plan.inputs));
    shared.changesByScenario['plan:with_child'] = { living: 3_500 };
    const draft = structuredClone(shared.inputs);
    const family = draft.expense_builder!.scenarios[1];
    family.shared_monthly = 3_000;
    family.children = createDefaultInputs().expense_builder!.scenarios[1].children;
    draft.expense_builder!.active_scenario_id = family.id;
    const saved = applyWorkspaceInputs(shared, normalizeFamilyInputs(draft));
    expect(saved.inputs.living_expenses_monthly).toBeGreaterThan(3_500);
    expect(saved.changesByScenario).toEqual({ manual: { living: 3_500 }, 'plan:with_child': {} });
  });
});

describe('legacy migration', () => {
  it.each([
    [1, 0, { 1: 0, 2: 200_000 }],
    [2, 245_000, { 1: 100_000, 2: 245_000 }],
    [2, 0, { 1: 100_000, 2: 0 }],
  ] as const)('keeps v2 earner %i pay of %i and the other usual wage without writing to v2', (earner, salary, pay) => {
    const inputs = { ...createDefaultInputs(), earner1_wages_annual: 100_000 };
    inputs.expense_builder!.active_scenario_id = 'current';
    const saved = {
      version: 2, inputs: normalizeFamilyInputs(inputs), earner, salary, cushion: 0, example: true,
      floorsByScenario: { 'plan:current': { shopping: 0 }, 'plan:with_child': { travel: 120 } },
    };
    const storage = memory({ [key]: {}, [previousKey]: saved, [legacy]: { home_price: 822_000 } });
    const plan = loadWorkspace(storage);
    expect(plan).toEqual({
      version: 4, inputs: saved.inputs, cushion: 0, example: true, pay, changesByScenario: saved.floorsByScenario, visibleByScenario: {},
    });
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.getItem).not.toHaveBeenCalledWith(legacy);
    const updated = { ...plan, pay: { 1: 100_000, 2: 1 } };
    saveWorkspace(storage, updated);
    expect(storage.values.get(previousKey)).toBe(JSON.stringify(saved));
    expect(loadWorkspace(storage)).toEqual(updated);
  });

  it.each(['example', 'saved', 'reviewed', null])('respects original review metadata %j', review => {
    const plan = loadWorkspace(memory({ [legacy]: createDefaultInputs(), [status]: review }));
    expect(plan.example).toBe(review === 'example');
    expect(plan.changesByScenario).toEqual({});
    expect(results(plan).available).toBe(0);
    expect(plan.cushion).toBe(DEFAULT_GRID_CONFIG.surplus_threshold);
  });

  it('preserves older combined wages, manual costs, zero cushion and interest', () => {
    const plan = loadWorkspace(memory({
      [legacy]: { hhi_annual: 36_000, living_expenses_monthly: 2_405, apr: 0 },
      [grid]: { surplus_threshold: 0 },
    }));
    expect(plan).toMatchObject({
      inputs: { earner1_wages_annual: 36_000, earner2_wages_annual: 0, living_expenses_monthly: 2_405, apr: 0 },
      pay: { 1: 0, 2: 0 }, cushion: 0, example: false, changesByScenario: {},
    });
    expect(planScope(plan.inputs)).toBe('manual');
  });

  it('keeps custom plans, enabled amounts and payroll settings through repeated saves', () => {
    const inputs = createDefaultInputs();
    const builder = inputs.expense_builder!;
    const custom = structuredClone(builder.scenarios[1]);
    custom.id = 'custom';
    custom.label = 'Care & school';
    custom.buckets[0].items[0].enabled = false;
    custom.children![0].care = 'part_time';
    builder.scenarios.push(custom);
    builder.active_scenario_id = 'custom';
    inputs.living_expenses_monthly = 8_150;
    inputs.earner2_wa_cares_exempt = true;
    inputs.state_effective_rate_override = 0.07;
    const storage = memory({ [legacy]: inputs });
    const plan = loadWorkspace(storage);
    expect(plan.inputs).toEqual(inputs);
    expect(planScope(plan.inputs)).toBe('plan:custom');
    saveWorkspace(storage, plan);
    expect(loadWorkspace(storage)).toEqual(plan);
  });

  it.each([
    [{ dependable1: 90_000, lower1: 0, dependable2: 300_000, lower2: 300_000 }, { 1: 0, 2: 300_000 }],
    [{ dependable1: 90_000, lower1: 20_000, dependable2: 250_000, lower2: 201_000 }, { 1: 20_000, 2: 201_000 }],
    [{ dependable1: 90_000, lower1: 93_000, dependable2: 250_000, lower2: 201_000 }, { 1: 100_000, 2: 201_000 }],
    [{ dependable1: 0, lower1: 0, dependable2: 0, lower2: 0 }, { 1: 0, 2: 0 }],
    [{ dependable1: 100_000, lower1: 100_000, dependable2: 300_000, lower2: 300_000 }, { 1: 100_000, 2: 250_000 }],
    [null, { 1: 100_000, 2: 250_000 }],
  ] as const)('uses each valid lower salary or illustrates a single $50K drop for %j', (saved, pay) => {
    const inputs = { ...createDefaultInputs(), earner1_wages_annual: 100_000, earner2_wages_annual: 300_000 };
    const plan = loadWorkspace(memory({ [legacy]: inputs, [range]: saved }));
    expect(plan).toMatchObject({ pay, inputs });
  });
});

describe('damaged browser saves', () => {
  it.each([null, [], {}, { version: 4, inputs: [] }, { version: 5, inputs: createDefaultInputs() }])(
    'recovers valid legacy data if v4 is unusable (%j)', saved => {
      const storage = memory({ [key]: saved, [legacy]: { home_price: 822_000 } });
      expect(loadWorkspace(storage).inputs.home_price).toBe(822_000);
      expect(storage.setItem).not.toHaveBeenCalled();
    },
  );

  it('keeps valid inputs and discards malformed changes and unsafe amounts', () => {
    const storage = memory({ [key]: {
      ...createWorkspace(), pay: { 1: '200', 2: 0 }, cushion: -1,
      changesByScenario: {
        'plan:current': null, 'plan:with_child': { travel: -5, dining: 0, retirement: {}, shopping: '0', unknown: 42 },
        ['__proto__']: { living: 10 }, manual: { living: 1e300 }, constructor: { dining: 5 },
      },
    } });
    const plan = loadWorkspace(storage);
    expect(plan.inputs).toEqual(createWorkspace().inputs);
    expect(plan).toMatchObject({ pay: { 1: 225_000, 2: 0 }, cushion: DEFAULT_GRID_CONFIG.surplus_threshold });
    expect(plan.changesByScenario).toEqual({ 'plan:with_child': { dining: 0 }, manual: {} });
  });

  it('degrades malformed child data to the preserved monthly total', () => {
    const plan = createWorkspace();
    const child = plan.inputs.expense_builder!.scenarios[1].children![0];
    Object.assign(child, { items: [null] });
    plan.inputs.state = 'constructor';
    const { inputs, cushion } = loadWorkspace(memory({ [key]: plan }));
    expect(planScope(inputs)).toBe('manual');
    expect(inputs.living_expenses_monthly).toBe(plan.inputs.living_expenses_monthly);
    expect(Number.isFinite(computeBudget(inputs, cushion).ceiling)).toBe(true);
  });

  it('does not overwrite unreadable JSON while recovering an example', () => {
    const storage = memory();
    storage.values.set(key, '{');
    storage.values.set(legacy, 'undefined');
    expect(loadWorkspace(storage)).toEqual(createWorkspace());
    expect(storage.setItem).not.toHaveBeenCalled();
  });
});
