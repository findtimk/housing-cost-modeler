# Home Affordability — product requirements

Updated September 19, 2026. First iteration of the lifestyle-led budget workflow.

## Purpose

Help a household choose a home budget that preserves its desired lifestyle, savings commitments, cash reserves, and flexibility under explicitly chosen income and life scenarios.

The primary decision is the amount available for housing after protected commitments and an unallocated monthly cushion. Avoiding negative cash flow is a separate, less demanding boundary.

## Current experience

1. **Your budget:** enter baseline wages per earner, living expenses, pre-tax retirement, after-tax savings, and a monthly cushion. The app solves for the housing allowance and price ceiling. A home-price control, three-price comparison, and marginal income/price explanation make the tradeoff concrete.
2. **Explore:** compare income and home price while holding the other assumptions fixed. Center the grid on the exact baseline; adjust ranges without mutating the baseline. Colors and labels distinguish cushion preserved, positive but below cushion, and deficit. Ratios are optional reference values without affordability coloring.
3. **Breakdown:** inspect the baseline or a selected what-if. A what-if explicitly identifies the retained baseline and can be adopted deliberately. Cash flow, ownership costs, purchase cash, tax estimates, and expense categories use the same financial model as the other views. The calculation dialog exposes intermediate values.

Desktop uses a persistent assumptions sidebar. Tablet and phone use an assumptions dialog. Phone navigation uses the same view state as desktop, including back navigation. Result panels scroll independently from the assumptions.

## Protected commitments

- Per-earner annual wages establish the explicit household baseline. Changing one earner never resets the other earner or replaces wages with an arbitrary split basis.
- Living costs can be entered manually or derived from Current, With child, or Custom category plans.
- Pre-tax retirement and other cash payroll deductions reduce spendable cash; the tax model accounts for their federal/state deductions.
- After-tax savings are deducted after take-home. Users should exclude goals already represented in expense categories, such as education savings.
- The monthly cushion is unallocated breathing room after all entered spending and savings. It is distinct from accumulated cash reserves.
- Fresh examples use a $2,000/month cushion. Existing saved targets, including zero, are retained. This is a user-chosen commitment, not a universal affordability rule.

## Optional purchase-cash constraint

Users can supply available cash, estimated closing costs as a percentage of price, fixed repairs/moving/setup costs, and reserves to keep. The effective price ceiling is the lower of monthly capacity and cash capacity. Down payment stays fixed as a percentage of home price.

When disabled, purchase cash is explicitly not assessed. Enabling the check requires reviewing the inputs: a 2% closing-cost estimate is supplied, and available cash, setup, and retained reserves begin at zero. Zero reserves is visible in the cash result.

## Financial meaning and limits

The price is an estimated upper limit under the entered assumptions, not a recommendation to spend to the limit. It is rounded down to the nearest $1,000. Income needed to preserve the cushion is rounded up to the nearest $1,000; break-even income remains explicitly labeled as leaving $0.

Income is treated as wages received evenly through the year. Taxes use the 2026 standard deduction and simplified state estimates. No tax credits, itemization, plan contribution limits, or variable-pay timing. Mortgage insurance is unmodeled; below 20% down, the result is visibly provisional. Insurance and maintenance scale with price. Retirement readiness is not established by subtracting a contribution amount.

Full retirement projections, benefit-specific payroll treatment, fixed-dollar down payments, named multi-year stress scenarios, and lender qualification are later work. The current grid supports exploring lower household income at the same earner proportions; changing actual earner wages supports a different household baseline.

## Quality requirements

- All three views agree on cash flow, including payroll deductions and category-based expenses.
- The solved price meets the chosen cushion; a price above that boundary fails it.
- A cash-constrained price preserves closing/setup costs and retained reserves.
- Legacy manual expenses remain manual; existing valid values survive reload.
- Invalid grid steps, reversed bounds, and excessively dense ranges are rejected before calculation.
- Dialogs contain focus, close with Escape, and return focus; grid cells support keyboard navigation and activation.
- Common laptop, tablet, and phone layouts show useful results and permit access to every detail.

## Success criteria

A user can explain their monthly housing allowance, identify which constraint determines their price ceiling, see whether a candidate price preserves the cushion, and quantify the cost of another $100K of home. Editing and exploring should remain fast enough to feel immediate, while the full calculation remains inspectable.

See [SPEC.md](SPEC.md) for financial formulas and [VERIFICATION.md](VERIFICATION.md) for the test and browser-check record.
