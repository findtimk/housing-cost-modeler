# Home Affordability

A personal planning app that finds the home price that fits around a household's lifestyle, savings, and monthly cushion. An optional upfront-cash check also protects closing/setup costs and retained reserves.

## Run locally

```bash
npm install
npm run dev
```

The app uses React 19, TypeScript, Vite, and Tailwind. Budget inputs are saved locally in the browser.

## Validate

```bash
npm test
npm run lint
npm run build
npm run preview
```

The tests cover tax and housing formulas, published golden scenarios, per-earner grid/detail agreement, category expenses, budget boundaries, cash constraints, deduction regressions, migration, and grid validation. See [docs/VERIFICATION.md](docs/VERIFICATION.md) for the browser acceptance checklist and the latest results.

## How it works

**Your budget inputs** is the shared input panel: income, living costs and savings, home and mortgage costs, optional upfront cash, and tax/payroll settings. Desktop keeps it in the sidebar; smaller screens open it in a dialog.

**Your budget** presents one main answer and explains it in order:

1. **Estimated home-price limit**, with the living-cost snapshot in use and a home price to test. The limit and the monthly surplus at the tested price are separate results.
2. **How your monthly budget adds up:** take-home less living costs, after-tax savings, and the cushion leaves the housing allowance.
3. **Upfront cash:** an optional check of the down payment, closing/moving costs, and reserves. A compact prompt becomes an expandable result after applying the check.
4. **How family changes affect your budget:** a collapsed comparison of Today and Future family. Expanding shows each snapshot's limit and surplus at the same tested home price, plus the difference in monthly living costs. Selecting a snapshot updates every result view.
5. **Compare home prices:** three nearby prices, the cost of another $100K of home, and the after-tax effect of another $10K in annual wages.

**Explore** varies annual household income and price while holding other budget inputs fixed. **Breakdown** explains the current inputs or a selected what-if; using that what-if as the budget inputs is an explicit action.

**Family & lifestyle** edits children, life stages, care arrangements, individual costs, and shared living costs. Editing an inactive snapshot does not select it. The family comparison shows two limits and their monthly-cost difference, without introducing a third combined price limit.

Fresh values are visibly marked as examples. Existing saves without review metadata ask users to review their saved numbers. The separate review status changes only through **I've reviewed these inputs** or reset; editing and autosaving numbers do not silently dismiss that cue. Reset restores the example state.

The upfront-cash dialog keeps changes in a draft until **Apply cash check**. Opening, editing, cancelling, or pressing Escape leaves the applied budget unchanged. Missing available cash stays blank; an explicitly entered $0 is valid. Turning off the check preserves its saved values for later use and shows that cash is not included in the limit. The down-payment percentage stays constant as home price changes.

## Architecture

- `src/engine/`: pure tax, housing, cash-flow, expense, grid, and budget calculations.
- `src/engine/planningEngine.ts`: monthly/cash price ceilings, purchase-plan migration, baseline-centered grid ranges, range validation.
- `src/engine/familyCosts.ts` and `familyPlanning.ts`: per-child costs, count restoration, saved-snapshot migration, and comparisons through the same budget engine.
- `src/engine/cashDraft.ts`: validation, preview, and explicit application of upfront-cash drafts.
- `src/engine/inputReview.ts`: example/saved/reviewed metadata resolution, separate from financial inputs.
- `src/components/`: three result views, shared budget inputs, dialogs, and formatted inputs.
- `src/context/`: provider, stable context object, and consumer hook are separate so hot reload preserves the context boundary.
- `src/__tests__/`: financial and regression tests.

Cash flow subtracts taxes, pre-tax retirement, other pre-tax cash deductions, after-tax savings, living expenses, and total ownership cost. The grid and scenario use the same earner proportions and deductions.

Today’s category example totals $4,600/month. The Future family example adds $4,600 for one child, totaling $9,200/month. These are editable examples. Added children start with zero amounts marked for review; copying an existing child’s costs is explicit. Life stages describe snapshots and do not automatically price care or overwrite entered costs. Fresh examples use a $2,000 cushion; saved user targets are preserved.

The model does not assess retirement readiness or lender qualification. It uses simplified taxes and annualized wages, and excludes mortgage insurance. Sub-20% down-payment results are labeled provisional. See [docs/PRD.md](docs/PRD.md) and [docs/SPEC.md](docs/SPEC.md).
