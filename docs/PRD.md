# Home Affordability — product requirements

Updated September 20, 2026. Lifestyle-led budget workflow with a clear first-use sequence and Family & lifestyle planning.

## Purpose

Help a household choose a home budget that preserves its desired lifestyle, savings commitments, cash reserves, and flexibility under explicitly chosen income and life scenarios.

The primary decision is the amount available for housing after protected commitments and an unallocated monthly cushion. Avoiding negative cash flow is a separate, less demanding boundary.

## Current experience

**Your budget inputs** names the shared inputs everywhere: household income, living costs and savings, home and mortgage costs, optional upfront cash, and tax/payroll settings. **Today** and **Future family** are living-cost snapshots, not separate sets of all financial inputs. The selected snapshot appears beside the main result and in Explore and Breakdown.

### First use and input review

Fresh inputs are marked **Using example numbers until you review your inputs**, with an **Enter yours** action that opens or focuses household income. Existing valid saved numbers without review metadata instead show a saved-number review cue. The input panel offers **I've reviewed these inputs** as the explicit completion action.

Review status persists separately from the financial numbers. Editing, autosaving, or reloading examples does not silently mark them reviewed. Missing or malformed saved input payloads return to example status even if an old review flag remains. Reset replaces the inputs with examples and resets review status. The marker is an acknowledgement of the user's review, not a financial validation.

### Your budget hierarchy

1. **Estimated home-price limit:** one dominant answer under the selected budget inputs. The adjacent **Home price to test** control reports monthly surplus and whether the cushion and, when enabled, upfront cash cover that price. The tested price is distinct from the calculated limit.
2. **How your monthly budget adds up:** take-home less living costs, after-tax savings, and the monthly cushion explains the housing allowance immediately below the answer. Take-home already excludes taxes, pre-tax retirement, and other cash payroll deductions.
3. **Upfront cash:** a compact optional prompt explains the one-time purchase check. Once included, an expandable summary shows cash required and the surplus or shortfall at the tested home price.
4. **How family changes affect your budget:** a collapsed disclosure keeps alternate living-cost snapshots available without competing with the primary result. Expanded cards show each snapshot's price limit and monthly surplus at the same explicitly named home price. A monthly living-cost difference explains the tradeoff; no third combined limit is shown.
5. **Compare home prices:** nearby prices and marginal income/price effects are grouped together, with an action to explore a wider range.

Detailed modeling limits remain under **About this estimate**. Missing costs that materially affect a result, including unreviewed child costs or mortgage insurance below 20% down, stay visible beside the affected result.

### Explore and Breakdown

**Explore** compares income and home price with the other budget inputs fixed. Center the grid on the current inputs; adjust ranges without changing them. Colors and labels distinguish cushion preserved, positive but below cushion, and deficit. Ratios are optional reference values without affordability coloring.

**Breakdown** inspects the current inputs or a selected what-if. A what-if identifies the retained inputs and can be adopted deliberately. Monthly cash flow, ownership costs, upfront cash, tax estimates, and living-cost categories use the same financial model as the other views. The calculation dialog exposes intermediate values.

Desktop uses a persistent **Your budget inputs** sidebar. Tablet and phone use an input dialog. Phone navigation uses the same view state as desktop, including back navigation. Result panels scroll independently from the inputs.

## Protected commitments

- Per-earner annual wages establish the explicit household baseline. Changing one earner never resets the other earner or replaces wages with an arbitrary split basis.
- Living costs can be entered manually or derived from Today, Future family, or retained saved snapshots. Shared costs and individual child costs are counted once.
- Pre-tax retirement and other cash payroll deductions reduce spendable cash; the tax model accounts for their federal/state deductions.
- After-tax savings are deducted after take-home. Users should exclude goals already represented in expense categories, such as education savings.
- The monthly cushion is unallocated breathing room after all entered spending and savings. It is distinct from accumulated cash reserves.
- Fresh examples use a $2,000/month cushion. Existing saved targets, including zero, are retained. This is a user-chosen commitment, not a universal affordability rule.

## Optional upfront-cash constraint

Users can supply available cash, estimated closing costs as a percentage of price, fixed repairs/moving/setup costs, and reserves to keep. The effective price ceiling is the lower of monthly capacity and cash capacity. Down payment stays fixed as a percentage of home price.

Opening **Check upfront costs** creates a draft and leaves the applied budget unchanged. The dialog previews the cash required at the home price being tested. Available cash begins blank when never entered; closing costs begin at an editable 2%, with setup and reserves at $0. Blank is distinct from an explicitly entered $0. Invalid or incomplete drafts cannot be applied.

**Apply cash check** validates and applies every field together. **Cancel**, Escape, and closing the dialog discard the draft. **Turn off check** stops constraining the price while retaining the applied values, including an explicit zero, for a later draft.

The status distinguishes **Upfront cash not entered** from **Upfront cash not included** when saved cash values exist but the check is off. An enabled check is clearly included in the price limit. Disabled checks provide no passing cash verdict; zero protected reserves remains visible in an applied result.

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

## Family & lifestyle

The primary question is whether the same home fits both today's spending and a chosen stage of family life. Today and Future family are separate living-cost snapshots. Both can include children, and both share income, retirement, after-tax savings, cushion, and housing assumptions.

- Each child has a life stage, care arrangement, enabled monthly expense lines, and a cost-review marker. Stages are descriptive; changing a stage preserves entered amounts and requests another review.
- Regular childcare, food/clothing/supplies, backup care, healthcare, activities, education savings, and custom costs are editable. “No regular paid care” excludes only the regular-care line and retains its amount for restoration.
- New children begin with zero costs and a visible draft status. A user may explicitly copy the first child's costs and care arrangement, then adapt them. Zero-cost children can be confirmed as reviewed.
- Reducing the count preserves removed children. Increasing it restores stored entries before creating new children. Shared living costs never multiply with the child count.
- Editing a snapshot does not select it. Applying a snapshot explicitly changes all three result views; the selected living-cost snapshot is visible in each view.
- The collapsed Budget comparison shows monthly living costs, the monthly surplus at the same named home price, and each snapshot's home-price limit, including the optional upfront-cash constraint. It explains the monthly-cost difference once child costs are reviewed; pending child costs instead prompt review. The main headline uses the selected snapshot. These are independent snapshots, not a multi-year guarantee.
- Shared spending is independent between snapshots. Copying Today's shared spending into Future family requires an explicit in-app replacement action and leaves children unchanged.
- Legacy child buckets become one child's editable expenses with identical amounts, custom lines, and enabled states. Existing custom scenarios remain available. Manual totals stay manual until the user opts in; conversion copies the exact total into both snapshots and archives prior category drafts. A reconciliation reminder explains how to avoid entering existing child costs twice.

Child tax credits, automatic age-based cost estimates, scenario-specific income, inflation, and a year-by-year family timeline are outside this increment. Users enter their own costs and can change the shared wage inputs to explore reduced household income.
