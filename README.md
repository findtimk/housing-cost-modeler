# Home Affordability

Compare a home at your usual household income and after a job change. Choose how much spending and saving you want to protect and see how much of the remaining flexibility you would need.

## Run locally

Use Node 24 or newer. This is a client-side React and TypeScript app built with Vite.

```sh
npm ci
npm run dev
```

For a production preview, run `npm run build` followed by `npm run preview -- --host 127.0.0.1 --port 5186 --strictPort`. The browser stores each budget locally. The same browser, hostname and port are required to reopen that budget. There is no account or cloud sync.

## Try a budget

1. **Budget settings** sets usual annual wages for each earner, monthly savings, mortgage terms and taxes. **Edit expenses** changes the usual cost of living, including childcare. Each editor has a draft. Save to apply or close to discard.
2. Choose **Today** or **Future family**, type a home price and set your target monthly cushion. The price buttons move in $50,000 steps. The down payment and ownership cost update immediately. Upfront cash is informational.
3. Use the two **What-if annual pay** sliders or enter exact gross salaries, including $0, up to $20M each. Their sum is the what-if household income. Each salary stays where you set it, even if usual pay changes. **Match usual pay** copies both amounts from Budget settings in one undoable action.
4. Start with **Keep all**. Lower a lifestyle minimum only as far as you would actually go. Spending and contributions outside those adjustments stay fixed. Each plan remembers its own minimums.
5. Compare usual pay, what-if pay at usual spending, and what-if pay after every chosen cut. **Left / mo** includes the cushion. The smaller number shows how far above or below it you are. A positive balance can miss the target.
6. Expand **Compare pay & home prices** to vary either earner while holding the other at their what-if salary. The selection only affects this preview. Expand **Monthly breakdown** for the three cash flows, taxes, ownership costs, loan, down payment and an illustrative 2% closing-cost estimate.

The headline limit is the lower of the usual limit with usual spending and the what-if limit with all chosen cuts. The **What-if pay** row shows the price limit at the two slider amounts while preserving usual spending. Salary thresholds vary one earner at a time. Each row holds the other earner at their what-if pay, so the two rows cannot be added together. Room after cuts equals that person’s what-if salary less their required salary after adjustments.

## Assumptions and limits

- Annual gross wages are spread over 12 months. The 2026 tax estimate uses one return, the standard deduction, per-earner payroll caps, simplified state rates and Washington payroll premiums where applicable. It excludes credits and itemized deductions. It does not validate retirement eligibility or contribution limits.
- Pre-tax contributions reduce taxable income in the model. The adjusted calculation recomputes taxes before reporting monthly cash freed. The annual savings difference excludes lost growth and employer matching.
- The down payment percentage stays fixed as price changes. Housing includes principal, interest, property tax, insurance, maintenance and HOA fees. Mortgage insurance is excluded. Available cash, reserves, loan approval and retirement readiness require separate evaluation.
- Mortgage and annual ownership rates are editable. Price limits round down to $1,000. Required pay uses the first fitting $1,000 step, capped at an actual tested salary if it already works. The solver searches up to $20M per earner.
- Example budgets illustrate the controls. Replace them with real costs, including irregular bills and job-specific changes like health benefits. A manual living-cost total stays a single dial. Category budgets expose travel, dining and shopping when enabled. The family editor keeps child costs separate from those cuts.

## Maintenance and recovery

- `src/engine/flexibility.ts` computes the three scenarios, monthly flexibility and salary thresholds. It uses the same budget, cash-flow, housing and tax functions as the breakdown. Add a dial here and update the workspace key list, icons and regression fixtures together.
- `src/engine/workspace.ts` owns the saved schema, migrations and reconciliation of minimums. `src/engine/defaults.ts` retains legacy defaults for migration. Change fresh examples in `createWorkspace`.
- `src/hooks/useWorkspace.ts` groups typing and slider gestures into undo steps. The last 40 changes are undoable in the current tab session. A refresh restores the latest saved budget, without the undo stack.
- `src/components/` separates inputs, results, details and draft editors. The old Explore, purchase-check and review screens have been retired. Existing engine regression tests remain in place.
- Run `npm test`, `npm run lint`, `npm run build` and `git diff --check` before release. See [verification and rollback](docs/VERIFICATION.md) for test cases, baseline and recovery steps. Older design documents describe the previous interface.

### Saved budgets

The app reads `home-affordability-workspace-v3` first. For a v2 budget on the same origin, it imports the old slider amount for the selected earner and the other earner’s usual wages, preserving living costs, minimums and cushion. Older budgets use valid lower pay amounts from the legacy income range or illustrate a $50,000 pay cut for the higher earner, down to $0. The older format has no minimums, so initially all spending is protected. A fresh example includes illustrative travel and dining cuts.

The app never writes the old keys. Going back to the previous app shows the prior version's budget. Returning to this version restores the v3 budget. Changes in the two versions do not synchronize. Clearing browser site data removes local saves. Use a new storage key for future incompatible changes and retain a read-only migration path.
