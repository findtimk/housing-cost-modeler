import { createDefaultInputs, DEFAULT_GRID_CONFIG, migrateInputs } from './defaults.ts';
import { migrateIncomeRange, validateIncomeRange } from './incomeRange.ts';
import { resolveInputReviewStatus } from './inputReview.ts';
import { livingDials, type Earner, type Floors } from './flexibility.ts';
import type { ScenarioInputs } from './types.ts';

export type Workspace = {
  version: 3;
  inputs: ScenarioInputs;
  cushion: number;
  pay: Record<Earner, number>;
  floorsByScenario: Record<string, Floors>;
  example: boolean;
};

const KEY = 'home-affordability-workspace-v3';
const PREVIOUS_KEY = 'home-affordability-workspace-v2';
const FLOOR_KEYS: (keyof Floors)[] = ['travel', 'dining', 'shopping', 'retirement', 'savings', 'living'];

/** A manual total and a category plan can have the same name but different budgets. */
export function floorScope(inputs: ScenarioInputs): string {
  const builder = inputs.expense_builder;
  return builder?.mode === 'categories' ? `plan:${builder.active_scenario_id}` : 'manual';
}

function livingAmounts(inputs: ScenarioInputs, scope: string): Floors | undefined {
  const builder = inputs.expense_builder;
  if (builder?.mode !== 'categories') {
    return scope === 'manual' ? { living: inputs.living_expenses_monthly } : undefined;
  }
  const plan = builder.scenarios.find(s => `plan:${s.id}` === scope);
  if (!plan) return;
  const scoped = { ...inputs, expense_builder: { ...builder, active_scenario_id: plan.id } };
  const amounts: Floors = {};
  for (const dial of livingDials(scoped, {})) amounts[dial.key] = dial.usual;
  return amounts;
}

/** Apply a normalized editor draft as a single undoable change. */
export function applyWorkspaceInputs(workspace: Workspace, inputs: ScenarioInputs): Workspace {
  const previous = workspace.inputs;
  // The editor marks the source as edited even when a change is reversed before saving.
  const signature = (draft: ScenarioInputs) => JSON.stringify(draft, (key, value) => key === 'source' ? undefined : value);
  if (signature(previous) === signature(inputs)) return workspace;

  // The expense editor can save multiple plans together. Savings apply to every plan.
  const floorsByScenario = { ...workspace.floorsByScenario };
  for (const [scope, floors] of Object.entries(floorsByScenario)) {
    const before = livingAmounts(previous, scope);
    const after = livingAmounts(inputs, scope);
    function check(key: keyof Floors, oldAmount?: number, newAmount?: number) {
      const minimum = floors[key];
      if (oldAmount === newAmount || minimum === undefined || minimum < (newAmount ?? 0)) return;
      // Removing a stale minimum keeps future increases fully protected.
      if (floorsByScenario[scope] === floors) floorsByScenario[scope] = { ...floors };
      delete floorsByScenario[scope][key];
    }
    if (before && after) {
      for (const key of FLOOR_KEYS) check(key, before[key], after[key]);
    }
    check('retirement', previous.pre_tax_retirement_monthly, inputs.pre_tax_retirement_monthly);
    check('savings', previous.after_tax_retirement_monthly, inputs.after_tax_retirement_monthly);
  }
  return { ...workspace, inputs, floorsByScenario, example: false };
}

export function createWorkspace(): Workspace {
  const inputs = {
    ...createDefaultInputs(),
    earner1_wages_annual: 225_000,
    earner2_wages_annual: 225_000,
    home_price: 1_650_000,
    down_payment_pct: 0.25,
    apr: 0.068,
    pre_tax_retirement_monthly: 3_000,
    after_tax_retirement_monthly: 1_000,
  };
  return {
    version: 3,
    inputs,
    cushion: 500,
    pay: { 1: 175_000, 2: 225_000 },
    floorsByScenario: { [floorScope(inputs)]: { travel: 600, dining: 475 } },
    example: true,
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function amount(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
}

// Let storage access errors reach the app so it can report an unsaved session.
function read(storage: Pick<Storage, 'getItem'>, key: string): unknown {
  const raw = storage.getItem(key);
  if (raw === null) return null;
  try {
    return JSON.parse(raw, (_, value) =>
      typeof value === 'number' && Math.abs(value) > Number.MAX_SAFE_INTEGER ? null : value);
  } catch {
    return null;
  }
}

function readInputs(value: unknown): ScenarioInputs | null {
  if (!record(value) || ![value.home_price, value.earner1_wages_annual, value.earner2_wages_annual,
    value.hhi_annual, value.living_expenses_monthly].some(amount)) return null;
  // Use the existing nested family migration and manual-total recovery for both formats.
  const inputs = migrateInputs(value);
  if (Object.hasOwn(Object.prototype, inputs.state)) inputs.state = 'WA';
  return inputs;
}

function readFloors(value: unknown): Workspace['floorsByScenario'] {
  const result: Workspace['floorsByScenario'] = {};
  if (!record(value)) return result;
  for (const [scope, entry] of Object.entries(value)) {
    if (!record(entry) || (scope !== 'manual' && !scope.startsWith('plan:'))) continue;
    const floors: Floors = {};
    for (const key of FLOOR_KEYS) {
      const minimum = entry[key];
      if (amount(minimum)) floors[key] = minimum;
    }
    result[scope] = floors;
  }
  return result;
}

function higherEarner(inputs: ScenarioInputs): Earner {
  return inputs.earner2_wages_annual > inputs.earner1_wages_annual ? 2 : 1;
}

function usualPay(inputs: ScenarioInputs): Workspace['pay'] {
  return { 1: inputs.earner1_wages_annual, 2: inputs.earner2_wages_annual };
}

function readPay(inputs: ScenarioInputs, saved: Record<string, unknown>): Workspace['pay'] {
  const pay = usualPay(inputs);
  if (saved.version === 2) {
    const earner = saved.earner === 1 || saved.earner === 2 ? saved.earner : higherEarner(inputs);
    pay[earner] = amount(saved.salary) ? saved.salary : Math.max(0, pay[earner] - 50_000);
  } else if (record(saved.pay)) {
    for (const earner of [1, 2] as const) {
      const value = saved.pay[earner];
      if (amount(value)) pay[earner] = value;
    }
  }
  return pay;
}

function legacyPay(inputs: ScenarioInputs, saved: unknown): Workspace['pay'] {
  const pay = usualPay(inputs);
  const range = migrateIncomeRange(saved);
  const errors = validateIncomeRange(range, inputs);
  for (const earner of [1, 2] as const) {
    const lower = range[`lower${earner}`];
    if (lower !== null && !errors[`lower${earner}`] && !errors[`dependable${earner}`]) pay[earner] = lower;
  }
  if (pay[1] === inputs.earner1_wages_annual && pay[2] === inputs.earner2_wages_annual) {
    const higher = higherEarner(inputs);
    pay[higher] = Math.max(0, pay[higher] - 50_000);
  }
  return pay;
}

/** Read-only on load. The legacy keys stay intact for rolling back to the old app. */
export function loadWorkspace(storage: Pick<Storage, 'getItem'>): Workspace {
  for (const [key, version] of [[KEY, 3], [PREVIOUS_KEY, 2]] as const) {
    const saved = read(storage, key);
    if (!record(saved) || saved.version !== version) continue;
    const inputs = readInputs(saved.inputs);
    if (inputs) {
      return {
        version: 3,
        inputs,
        cushion: amount(saved.cushion) ? saved.cushion : DEFAULT_GRID_CONFIG.surplus_threshold,
        pay: readPay(inputs, saved),
        floorsByScenario: readFloors(saved.floorsByScenario),
        example: saved.example === true,
      };
    }
  }

  const inputs = readInputs(read(storage, 'home-affordability-inputs'));
  if (!inputs) return createWorkspace();
  const grid = read(storage, 'home-affordability-grid-config');
  const status = resolveInputReviewStatus(read(storage, 'home-affordability-input-review'), inputs);
  return {
    version: 3,
    inputs,
    cushion: record(grid) && amount(grid.surplus_threshold)
      ? grid.surplus_threshold : DEFAULT_GRID_CONFIG.surplus_threshold,
    pay: legacyPay(inputs, read(storage, 'home-affordability-income-range')),
    floorsByScenario: {},
    example: status === 'example',
  };
}

export function saveWorkspace(storage: Pick<Storage, 'setItem'>, workspace: Workspace): void {
  storage.setItem(KEY, JSON.stringify(workspace));
}
