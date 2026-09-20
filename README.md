# Home Affordability

A personal planning app that finds the home price that fits around a household's lifestyle, savings, and monthly cushion. Optional purchase-cash constraints protect closing/setup costs and retained reserves.

## Run locally

```bash
npm install
npm run dev
```

The app uses React 19, TypeScript, Vite, and Tailwind. Assumptions are saved locally in the browser.

## Validate

```bash
npm test
npm run lint
npm run build
npm run preview
```

The tests cover tax and housing formulas, published golden scenarios, per-earner grid/detail agreement, category expenses, budget boundaries, cash constraints, deduction regressions, migration, and grid validation. See [docs/VERIFICATION.md](docs/VERIFICATION.md) for the browser acceptance checklist and the latest results.

## How it works

- **Your budget** solves for a monthly housing allowance and price ceiling after entered spending, savings, and cushion. It compares three nearby prices and explains marginal changes.
- **Explore** varies annual household income and price, marks the baseline, and distinguishes surplus above the cushion from merely positive cash flow.
- **Breakdown** explains a baseline or hypothetical scenario. Adopt a hypothetical scenario explicitly to change the baseline.
- The optional cash check limits price using available funds after closing costs, setup, and retained reserves. The down-payment percentage remains constant as price changes.

## Architecture

- `src/engine/`: pure tax, housing, cash-flow, expense, grid, and budget calculations.
- `src/engine/planningEngine.ts`: monthly/cash price ceilings, purchase-plan migration, baseline-centered grid ranges, range validation.
- `src/components/`: three result views, shared assumptions, dialogs, and formatted inputs.
- `src/context/`: provider, stable context object, and consumer hook are separate so hot reload preserves the context boundary.
- `src/__tests__/`: financial and regression tests.

Cash flow subtracts taxes, pre-tax retirement, other pre-tax cash deductions, after-tax savings, living expenses, and total ownership cost. The grid and scenario use the same earner proportions and deductions.

Current category examples total $4,600/month or $9,200/month with the child/family plan. These are editable examples. Fresh plans use a $2,000 cushion; saved user targets are preserved.

The model does not assess retirement readiness or lender qualification. It uses simplified taxes and annualized wages, and excludes mortgage insurance. Sub-20% down-payment results are labeled provisional. See [docs/PRD.md](docs/PRD.md) and [docs/SPEC.md](docs/SPEC.md).
