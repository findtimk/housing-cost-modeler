# Home Affordability

Check how much money a home leaves each month. Try a salary change or different spending and savings, then see whether the household can still cover its target cushion.

## Run locally

Use Node 24 or newer. This is a client-side React and TypeScript app built with Vite.

```sh
npm ci
npm run dev
```

For a production preview, run `npm run build` followed by `npm run preview -- --host 127.0.0.1 --port 5186 --strictPort`. The browser stores each budget locally. The same browser, hostname and port are required to reopen that budget. There is no account or cloud sync.

## Try a budget

1. **Budget settings** sets baseline annual income for each earner, monthly savings, mortgage terms and taxes. **Edit budget** changes baseline living costs, including childcare. Each editor has a draft. Save to apply or close to discard.
2. Choose **Today** or **Future family**, type a home price and set your target monthly cushion. The price buttons move in $50,000 steps. The down payment and ownership cost update immediately. Upfront cash is informational.
3. Use the two **What-if income** sliders or enter exact gross salaries, including $0, up to $20M each. Their sum is the what-if household income. Each salary stays where you set it, even if baseline income changes. **Reset to baseline** copies both amounts from Budget settings in one undoable action.
4. In **Spending & savings**, use **Choose items** to add or remove shortcuts. You can try higher or lower costs, including childcare for an active child. Removing a shortcut restores its baseline amount. **Reset changes** restores all amounts while keeping the shortcuts. Each plan remembers its own changes and choices.
5. The headline shows the monthly balance at the selected price, including the cushion. The line beneath compares it with your target. The comparison only appears when pay or the budget differs. Income changes use baseline spending and savings first, then the final row applies any spending or savings edits.
6. Expand **Household income & home prices** to compare monthly cash left across five annual household incomes and five home prices. Rows step by $25,000 and prices by $50,000. Each row preserves the two what-if salaries’ proportions. If both salaries are zero, the preview splits higher incomes equally. Select a cell or use arrow keys to preview it without changing your budget.
7. Expand **Monthly breakdown** for cash flows, taxes, ownership costs, loan, down payment and an illustrative 2% closing-cost estimate.

The price limit uses the active what-if income and spending changes, with a fixed down payment percentage. It shows the down payment at that limit separately. The salary examples use the selected home and vary one earner at a time. Each holds the other earner at their what-if income, so the two minimum salaries cannot be added together.

## Assumptions and limits

- Annual gross wages are spread over 12 months. The 2026 tax estimate uses one return, the standard deduction, per-earner payroll caps, simplified state rates and Washington payroll premiums where applicable. It excludes credits and itemized deductions. It does not validate retirement eligibility or contribution limits.
- Pre-tax contributions reduce taxable income in the model. The adjusted calculation recomputes taxes before reporting monthly cash freed. The annual savings difference excludes lost growth and employer matching.
- The down payment percentage stays fixed as price changes. Housing includes principal, interest, property tax, insurance, maintenance and HOA fees. Mortgage insurance is excluded. Available cash, reserves, loan approval and retirement readiness require separate evaluation.
- Mortgage and annual ownership rates are editable. Price limits round down to $1,000. Required pay uses the first fitting $1,000 step, capped at an actual tested salary if it already works. The solver searches up to $20M per earner.
- Example budgets illustrate the controls. Replace them with real costs, including irregular bills and job-specific changes like health benefits. A manual living-cost total stays a single dial. Category budgets expose enabled expenses and included children’s costs. Education savings are counted inside living costs and included in the annual savings change.

## Maintenance and recovery

- `src/engine/flexibility.ts` computes the three scenarios, monthly flexibility and salary thresholds. It uses the same budget, cash-flow, housing and tax functions as the breakdown. Shortcuts use stable IDs. New expense items appear in the picker automatically.
- `src/engine/workspace.ts` owns the saved schema, migrations and reconciliation of monthly adjustments. `src/engine/defaults.ts` retains legacy defaults for migration. Change fresh examples in `createWorkspace`.
- `src/hooks/useWorkspace.ts` groups typing and slider gestures into undo steps. The last 40 changes are undoable in the current tab session. A refresh restores the latest saved budget, without the undo stack.
- `src/components/` separates inputs, results, details and draft editors. The old Explore, purchase-check and review screens have been retired. Existing engine regression tests remain in place.
- Run `npm test`, `npm run lint`, `npm run build` and `git diff --check` before release. See [verification and rollback](docs/VERIFICATION.md) for test cases, baseline and recovery steps. Older design documents describe the previous interface.

### Saved budgets

The app reads `home-affordability-workspace-v4` first. A v3 budget retains both salaries and existing spending cuts. A v2 budget imports the selected salary and the other earner’s baseline income. Earlier budgets use valid lower pay amounts from the old income range or illustrate a $50,000 pay cut for the higher earner, down to $0. A fresh example starts with no spending cuts.

The app only writes v4 on edits. Rolling back to the previous app shows the prior version’s budget. Returning to this version restores the v4 budget. Changes in the two versions do not synchronize. Clearing browser site data removes local saves. Use a new storage key for future incompatible changes and retain a read-only migration path.
