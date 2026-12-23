# Baseline and what-if wording

- Run `npm test`, `npm run lint`, `npm run build` and `git diff --check`. The 420 tests cover the result card, income and budget edits, comparison labels, down payment previews and saved inputs.
- In a fresh Future family sample, set the home to $1.7M and salaries to $388K and $23K. The income line should identify $411K in annual household income. The result should show $1,546 left each month, $1,046 above the cushion. The down payment at 25% is $425K. Previewing $1.8M should show a $450K down payment.
- Verify that Reset to baseline restores both salaries and keeps spending edits. Reset changes in Spending & savings should preserve both salaries.
- The local rollback tag is `rollback/before-baseline-labels` at `b3b7da0`. Use the switch and rebuild instructions below. Both versions share the same v4 save.

---

# Household income and home prices

- Run `npm test`, `npm run lint`, `npm run build` and `git diff --check`. The 418 tests include all 25 cells of a single-income example, proportional salaries, individual payroll exemptions, zero earnings, keyboard navigation and preview isolation.
- To reproduce the grid from a fresh sample, use Future family, $452,000 and $0 annual salaries, a $1.8M home, $10,075 monthly living costs, $4,000 pre-tax retirement and $1,000 after-tax savings. Keep 25% down, 6.8% over 30 years and a $500 cushion. The center column shows $1,845 left at $452K, $323 left at $427K and a $1,200 deficit at $402K. At $226K per earner the center cell shows $768 left.
- Chromium checks cover preview selection and keyboard controls, unchanged saved inputs, reload, salary splits and layout at 14 viewport widths from 320 to 1440 pixels.
- To roll back just this table, use the procedure below with `rollback/before-household-grid` at `0c53880`. Both versions use the same v4 save. Changes to saved budgets in either version apply to both.

---

# Monthly budget and adjustable expenses

## Previous release

- Run `npm test`, `npm run lint`, `npm run build` and `git diff --check`. The automated suite includes 413 tests across 17 files, with 250 seeded comparisons of price and income boundaries.
- The Chromium production preview was exercised between 320 and 1440 pixels wide. Checks include the sample budget, two different salaries, the $500,000 and $0 split, the two zero salaries, one-at-a-time pay examples, changing plans, choosing items, editing childcare, groceries and retirement, reload, removal, undo and reset.
- To reproduce the screenshot, use a fresh example, Today, a $2,000,000 home, $228,000 and $225,000 annual pay, 25% down, 6.8% for 30 years and a $500 cushion. The expected balance is $5,669/mo, or $5,169 above the cushion. The model allows either salary to drop about $89,000 while the other stays fixed. The estimated limit is $2,741,000 with $685,250 down. Select Match usual pay to see $5,486 left at the selected home. Switch to Future family to see $886 left with the same pay.

## Roll back this release

Stop the preview and use a clean working tree. The previous two-slider version is tagged `rollback/before-monthly-budget` at `cedfcc7`. Switch back with `git switch --detach rollback/before-monthly-budget`. To restore the updated version, run `git switch feature/lifestyle-flexibility`. After either switch, run `npm run build` and `npm run preview -- --host 127.0.0.1 --port 5186 --strictPort`, then refresh the same browser tab.

The previous release reads its v3 save. This version reads v4 first, then imports earlier data if needed. Changes in one version leave the other version’s storage untouched. Keep the browser, host and port the same. The notes below describe older releases.

---

# Two independent what-if salaries

December 20, 2026. The single-slider build is tagged `rollback/before-independent-pay` at `f2e384d`. Use that tag in the rollback commands below to recover the single-slider version. The older `rollback/pre-lifestyle-flexibility` tag restores the original multi-view app. The two-slider app uses a separate v3 save so the older versions retain their own values.

- Run the 407 tests, lint, production build and whitespace checks. Tests cover editing both salaries in either order, keyboard endpoints, zero for both earners, different payroll exemptions, round trips through storage, explicit matching of usual pay and per-earner thresholds.
- Start with $250,000 + $200,000 usual pay. Set the second what-if salary to $0 and the first to $500,000. Reload. Expect $500,000 what-if household income and $450,000 usual income. Check that changing usual pay in settings leaves both sliders unchanged. **Match usual pay** should copy both wages, and Undo should restore both prior amounts.
- In the $1.65M fixture below, the single-earner $500K scenario shows $6,510 left at usual spending and $7,510 after cuts. The combined limit is still $1,947,000 because usual pay sets the limit. Switching the earner explored in the grid preserves both salaries and the household total.
- Verified both slider endpoints, Match usual pay, Undo, reload, comparison grid and monthly ledger in the local production preview. Checked 15 emulated widths from 320 through 1440 CSS pixels with both details open.

---

# Job changes and lifestyle minimums

December 20, 2026. Initial single-slider release. The rollback steps also apply to the two-slider update above.

## Roll back or restore

The prior release is tagged locally as `rollback/pre-lifestyle-flexibility` at `6550b79`. The new interface is on `feature/lifestyle-flexibility`. There is no deployment step in these instructions.

Stop the local preview before switching versions. With a clean working tree, the following opens the known baseline even if main moves later.

```sh
git switch --detach rollback/pre-lifestyle-flexibility
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 5186 --strictPort
```

Stop that preview and return to the new version with the following commands.

```sh
git switch feature/lifestyle-flexibility
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 5186 --strictPort
```

Keep the same browser origin for each version. Earlier storage keys and the new workspace are independent. Do not clear site data during the switch. For a future hosted rollback, serve the old build at the original origin and keep the same separation of storage keys.

## Verification

- Switched from the committed feature to the previous main at `6550b79`. All 299 original tests and the production build passed. Switched back to `3ab7745`. All 392 tests across 17 files, lint, production build and whitespace checks passed. This local rehearsal reused installed dependencies.
- The financial suite covers fraction-of-a-dollar boundaries, zero-interest loans, taxes on retirement adjustments and 250 seeded combinations of prices, terms, wages, exemptions by state, expenses, minimums and cushions. The boundary check prices each of the three scenarios at its displayed limit and one step above, and evaluates salary thresholds one step below.
- The React tests cover form saves and cancellation, protected categories, manually entered living costs, custom snapshots, changes to either earner, grouped undo, redo, reset, storage failures, reload, migration and preview isolation. The test environment simulates native dialogs. Keyboard, focus and rendering were also checked in the in-app browser.
- In the browser, checked normal and adjusted budgets, the keep-all action, switching snapshots, undoing multiple edits, reloading, Escape and focus restoration, as well as the matrix and monthly ledger. At 320, 360, 390, 430, 570, 620, 768, 880, 881, 930, 1049, 1080, 1280 and 1440 CSS pixels, the document stayed within the viewport with both details open. These are emulated widths in one browser, without hardware device coverage.

## Repeatable financial examples

Use a 30-year loan at 6.8% with 25% down and annual property tax, insurance and maintenance rates of 1%, 0.5% and 1%. Use $0 HOA, WA joint filing, no payroll exemptions, $3,000 pre-tax retirement, $1,000 after-tax savings and $9,950 living costs per month. The $500 cushion is included in money left. Reduce $1,500 travel to $750 and $850 dining to $600. Hold earner 2 at $200,000.

| Home | Household pay change | Usual left | New job left | Adjusted left | Cuts needed for cushion | Down payment |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| $1.65M | $450K to $400K | $2,577 | −$468 | $532 | $968 | $412,500 |
| $1.95M | $500K to $450K | $3,341 | $485 | $1,485 | $15 | $487,500 |
| $2.05M | $500K to $450K | $2,644 | −$212 | $788 | $712 | $512,500 |

At $1.65M the usual, new and adjusted price limits display $1,947,000, $1,511,000 and $1,654,000. The first earner needs about $216,000 with no cuts and $200,000 at the minimums. Cutting pre-tax retirement by $500 more releases $380 per month in this case and reduces annual contributions by $6,000. The other plan and usual amounts stay unchanged.

An independent arithmetic check used the discounted value of 360 payments and the federal base-tax-plus-marginal-rate formula. All six unadjusted balances above agreed with the app to the displayed dollar. The 2026 parameters were cross-checked against the [IRS joint rate table](https://www.irs.gov/irb/2025-45_IRB), [standard deduction](https://www.irs.gov/newsroom/working-families-tax-cuts-individuals-and-workers), [Additional Medicare tax](https://www.irs.gov/taxtopics/tc560), [Social Security wage base](https://www.ssa.gov/OACT/COLA/cbb.html), [Washington Paid Leave](https://paidleave.wa.gov/estimate-your-paid-leave-payments/) and [WA Cares](https://wacaresfund.wa.gov/how-it-works). No other state's effective rate was independently validated.

---

# Explore visual simplification — verified

September 27, 2026. Local preview at `http://127.0.0.1:5197/`. This checkpoint supersedes the earlier grid layout below. No dependencies or underlying tax/housing formulas changed.

## Automated checks

- `npm test`: **299 tests across 12 files**. Eleven new tests check curve/grid agreement, unequal earner proportions and deductions, exact selected incomes, selections outside the configured range, a single-income range, zero-wage fallback, price changes without input mutation, chart bounds, continuous colors, and signed-dollar rounding.
- `npm run build`, `npm run lint`, and `git diff --check`: passed.

## Browser checks

- Reviewed Budget, Explore, and Breakdown at desktop width; reviewed phone charts at 390×844 and 320×740. No document-level horizontal overflow at 320px.
- Each matrix cell has one signed amount. Click selects in place; arrow keys update the selection with one tab stop and one selected cell.
- From the example $400K income / $1.4M home, one slider arrow changes income to $401K and monthly cash from $2,916 to $2,977. Changing the explored price to $1.7M gives $1,025; Full breakdown agrees and explicitly retains the original $400K / $1.4M budget inputs. Back to Explore retains the scenario. Your inputs returns the chart to the baseline.
- The one-home chart is the default on phones. Selected-point labels, zero/cushion references, home-price input, and income slider remain readable at narrow widths. A custom single-income range shows the point and disables the slider without invalid geometry.
- Chart choice and selection survive a round trip through Breakdown. Resetting to Your inputs remains at the baseline after navigating away and back; exploration state does not persist into saved financial inputs.
- An isolated `localhost` origin was used for saved income-range edits. The shortened Budget comparison and collapsed Explore summary agree: $250K lower-income wages show $5,592 short, $350K dependable wages show $17 short, and $400K expected wages show $2,916 left. Expanded cards fit at 320px.
- Thresholds expand on demand and show $385K for the $2K cushion and $351K for zero cash left at the example home. The alternate PITIA metric still shows 24% at the baseline.
- Temporary viewport overrides were reset after browser checks; the user preview remains running on Explore.

---

# Income sensitivity and income-range check — verified

September 26, 2026. Local implementation, with a preview at `http://127.0.0.1:5197/`. No dependencies or underlying tax/housing formulas changed.

## Automated checks

- `npm test`: **288 tests across 11 files**. The 28 new income-range tests cover missing versus zero wages, malformed persistence/drafts, per-earner ordering, changed expected wages, fixed-income scenarios, one-earner loss, savings protection, the four monthly-cushion outcomes, upfront-cash independence, selected-price recalculation, and agreement with grid/solver thresholds.
- `npm run build`, `npm run lint`, and `git diff --check`: passed.

## Browser checks

Verified against an isolated preview origin using example inputs; no existing saved-user origin was edited.

- Empty fields and an earner's dependable wages above expected wages block Apply with accessible field errors.
- Applying $360K dependable and $300K lower-income totals at the $400K / $1.4M example shows $533 and −$2,770 monthly cash flow, while preserving the original $2,916 surplus and $1,540,000 displayed price ceiling.
- Applied ranges survive reload. Cancel and Escape discard drafts, and Escape restores focus. Explicit $0 wages apply successfully.
- Explore shows dollar cushion margins and the separate income-for-cushion row. Arrow-key navigation remains functional.
- Selecting the $425K / $1.5M cell shows its $3,788 surplus and recomputes the saved expected-income range at $1.5M ($2,265 left at the budget's $400K expected wages). Copy explicitly identifies the saved expected wages when the what-if income differs.
- Lowering expected wages beneath a saved dependable amount requests review and retains the saved range. Restoring expected wages restores the comparison.
- Tab wraps inside the dialog. Clear range persists through reload. Test edits were cleared and expected wages restored before delivery.
- Visual checks at 1280×720/800, 390×844, and 320×740 covered the comparison card and editor. The dialog keeps its footer visible while fields scroll. A hidden grid caption was contained within the grid card to remove an extra document scrollbar; the 320px grid now has no document-level overflow.
- Final reload produced no browser warnings or errors. The temporary viewport override was reset.

The check holds spending/savings fixed, uses annual wages, and does not predict income or model variable-pay timing. Monthly resilience and upfront cash remain distinct. The selected home-price limit still uses expected income; the new comparison explains its dependence on that income.

---

# First-use UX reorganization — verified

September 20, 2026. Implemented the approved first-use review on top of the family iteration. No financial formulas or dependencies changed. This checkpoint includes family planning and the first-use UX changes.

## Automated and source checks

- `npm test`: **260 tests passed across 10 files**. Adds 29 cash-draft tests, 21 input-review tests, and three legacy display-label regressions to the previous 207.
- `npm run build`, `npm run lint`, and `git diff --check`: passed.
- An independent source review checked context integration, local cash drafts, family selection, persistence, and modal composition. It caught and corrected missing-input review metadata and inconsistent disabled-cash wording.
- Cash cases cover missing input versus explicit zero, invalid fields, apply-only mutation, preserved saved amounts when disabled, draft previews, and legacy cash metadata.
- Input-review cases cover fresh examples, saved values, persisted review state, and missing/malformed financial payloads. Review metadata cannot hide examples when the financial payload is missing.
- Legacy scenario names normalize to Today / Future family without changing stable identifiers, custom labels, or amounts.

## Browser validation

Completed after the Mac was unlocked, against isolated origin `http://127.0.0.1:5193/`. **65 successful visible-state assertions** cover the flows below. These are browser acceptance checks, not a checked-in Playwright suite.

| Flow | Verified result |
|---|---|
| Fresh examples / reload / review / reset | Example cue persists until explicit acknowledgement; acknowledgement survives reload; reset restores the cue |
| Enter yours | Opens the mobile/tablet input drawer and focuses Earner 1; desktop focuses the existing input |
| Example guidance across views | Budget, Explore, and Breakdown retain the same cue, including on phone |
| Budget hierarchy | One primary limit, monthly allocation next, cash, collapsed family comparison, then nearby prices |
| Cash opening / editing / Cancel / Escape | Unapplied amounts never change the budget; cancel discards drafts |
| Missing cash / explicit zero | Missing amount blocks Apply; explicit $0 applies a zero cash ceiling and remains distinguishable after disabling |
| $500K available / 2% closing / $10K setup / $60K reserves | At a $1.4M home: displayed limit $1,343,000 and $18K cash shortfall; reload preserves applied amounts |
| Disable / reopen cash | Monthly ceiling restored; saved cash values retained; wording says not included |
| Cash dialog keyboard and footer | Available-cash field receives initial focus; Tab wraps; Escape returns to its trigger; applying/disabling focuses the replacement result/action; action buttons stay visible while fields scroll |
| Today selection | Budget ceiling $2,247,000 and surplus $7,516; Explore and Breakdown agree |
| Nearby-price navigation | $1.3M Today comparison shows $8,167 surplus, preserves the $1.4M baseline, and returns to Budget; grid-origin comparison returns to Explore |
| Scenario adoption | Explicit adoption replaces baseline; returning to Budget shows the adopted price |
| Grid / calculations | ArrowRight advances one price column; zero step disables Apply; calculations opens and Escape restores focus |
| Add/edit child | New child starts at $0 with review notice; $700 care + $150 activities yields $10,050 living costs, $2,066 surplus, and $1,410,000 ceiling |
| Draft propagation | Draft-child notice remains visible while comparison is collapsed and follows the active costs into Explore and Breakdown |
| Reduce / restore children | Entered care amount survives removal/restoration; review can be acknowledged |
| Inactive family edits | Today stays active after editing Future family and reloading; selecting the edited family then gives the expected $1,966 surplus |
| Nested phone dialogs | Cash and family editors open above budget inputs; Escape returns to the underlying trigger, then to the page |
| Returning saved inputs | Original preview shows the saved-input cue; all displayed input values, price ceiling, and surplus remain identical after reload |

Visual inspection covered **1280×720, 800×1000, 390×844, and 320×740**. Testing found and corrected a narrow family-card overflow, keyboard focus restoration during dialog removal, and premature blank-field validation during development-mode focus replay. The affected checks were rerun successfully. The cash dialog now has a fixed action footer, and the narrow header keeps its labels readable. No page/card overflow remains in the checked layouts; the comparison grid intentionally scrolls within its container.

Both the isolated test page and the original preview produced **no console warnings or errors** on final reload. The viewport override was reset, test examples were restored, and the temporary tab was closed. The existing preview at `http://127.0.0.1:5187/` was left open with the user's saved numeric inputs unchanged. Build, lint, all 260 tests, and whitespace checks were rerun after the fixes.

---

# Family & lifestyle verification

September 20, 2026. The previous tested iteration is committed locally as `93ce233`. Family planning is a separate working-tree change.

## Automated checks

- `npm test`: **207 tests passed across 8 files**. All prior 172 tests remain; the family suite contains 35 cases, including four live-session migration regressions.
- `npm run lint`, `npm run build`, and `git diff --check`: passed after final fixes.
- No package dependencies added.

Coverage includes zero/multiple children, distinct care arrangements and stages, disabled expenses, education savings counted once, count reduction/restoration, retained custom expenses, legacy child-bucket migration, manual-mode opt-in, repeated conversion with unique archives, malformed saved-data recovery, reload idempotence, comparison immutability, cash constraints, and grid/detail/budget agreement.

## Live-session child-count correction

The first family implementation migrated saved inputs at page initialization but did not normalize legacy state retained by an already-open session during Fast Refresh. The comparison could therefore show the old “With child” label and a zero count even while the $4,600 child bucket remained included in its $9,200 total.

The provider now normalizes family state before exposing it to any view or persistence effect, and both input mutation paths apply the same normalization. Four regression cases bypass page-load migration to check the live-state path, financial preservation, existing edits, intentional zero-child plans, and manual totals. Browser verification confirmed “1 child included,” $9,200 living costs, a $1,540,000 displayed limit, and $2,916 surplus before and after reload.

## Browser acceptance checks

**38 passing visible-state assertions** were recorded against an isolated localhost origin. The original preview origin was reloaded to verify migration and its prior $2,916 surplus was preserved. The browser checks are an acceptance record, not a checked-in Playwright suite.

| Flow | Verified result |
|---|---|
| Add a second child | New costs are zero and visibly marked for review; shared costs remain $4,600 |
| Enter school-age care $700 and activities $150 | Living costs $10,050; surplus $2,066; displayed price ceiling $1,410,000 |
| Reduce and restore child count | Saved amounts, stage, care, and review state return |
| Change life stage | Costs stay entered; another review is requested |
| No regular paid care, then restore care | Only the regular-care line is excluded and subsequently restored |
| Explore and Breakdown | The family scenario agrees with the main budget and identifies the active plan |
| Select Today | Surplus returns to $7,516 under the original shared lifestyle assumptions |
| Edit inactive Family plan and reload | Today stays selected; the edited Family plan is retained and applies only when selected |
| Copy a child's costs | Only individual child costs copy; copied costs remain marked for review |
| Draft plan in all three result views | Visible draft notice follows the active snapshot |
| Shared costs with three children | An extra $100 of groceries adds $100 once |
| Custom shared expense | Label, amount, and total update on a 320px phone layout |
| Copy shared costs from Today | Cancel preserves edits; explicit replacement preserves all children |
| Convert an $8,000 manual total | Both snapshots start at exactly $8,000; previous category plans remain in Saved plans |
| Reconcile manual costs | $7,500 shared plus $500 childcare retains the $8,000 total |
| Nested mobile assumptions dialog | Closing the family planner returns to assumptions; closing assumptions returns to results |
| Reload converted plan | Manual-derived shared amount, child costs, and selected snapshot survive |
| Keyboard boundaries | Shift+Tab wraps to Done; Tab wraps to Close; Escape closes and focus returns to the entry control |

Visual inspection covered desktop 1280×720, tablet 800×1000, phone 390×844, and narrow phone 320×740. No page-level or editor horizontal overflow was found in the checked phone layouts. Dialog header and footer remain accessible while the body scrolls. The viewport override was reset after testing. Final reload of the original preview produced no console errors or warnings.

Life stages do not supply automatic market prices. New costs require review; the original one-child example remains an editable example. Income is shared between snapshots. The model still excludes child tax credits, inflation, and multi-year projections.

---

# First-iteration verification

September 19, 2026. Local implementation; no hosted deployment or financial-account changes.

## Automated checks

- `npm test`: **172 tests passed across 7 files**. The original 140 tests remain, including all golden tax/housing scenarios. The added planning suite contains 32 tests.
- `npm run lint`: passed.
- `npm run build`: TypeScript and production bundling passed.
- `git diff --check`: passed.

The added suite covers:

- Independently calculated default results: $2,916.20 monthly surplus and a $1,540,784.49 monthly price limit at a $2,000 cushion.
- Boundary behavior: the solved price preserves the target; a higher price fails it.
- Monotonic effects of income, living expenses, pre-tax savings, after-tax savings, and cushion.
- $12,000 annual cash payroll deduction: $240 monthly tax saving and $760 monthly reduction in surplus.
- Consistent deductions and per-earner taxes across scenario, grid, and target-income solver.
- Cash capacity after down payment, closing, setup, and reserves; separate unknown/fit/shortfall states.
- Zero income, zero interest, 100% down, fixed HOA, and models with no price-dependent cost.
- Existing valid saved assumptions, legacy manual expenses, and damaged saved-data recovery.
- Invalid or overly dense grid ranges; inclusion of normal and low-income baselines.
- Distinct $50K grid labels and mortgage rates such as 6.375% without misleading rounding.

Run the four commands above from the canonical app directory. There are no new package dependencies.

## Browser acceptance checks

These were exercised against the running app using browser automation and 25 passing visible-state assertions. Final cold reload and navigation produced no console errors or warnings. They are a repeatable acceptance checklist; the browser automation is not a checked-in Playwright suite.

| Flow | Result |
|---|---|
| Fresh examples | $400K income, $1.4M home, $2K cushion produce $2,916 surplus and displayed ceiling $1,540,000 |
| Raise earner 1 from $200K to $210K | Surplus becomes $3,525; earner 2 remains $200K |
| Raise cushion to $3K at original wages | Displayed ceiling becomes $1,387,000 |
| Reduce home by $50K | Surplus becomes $3,242; the $3K cushion is preserved |
| Enter $12K other annual payroll deductions | Surplus becomes $2,156; breakdown deducts $1K once and shows $20,467 take-home |
| Grid/detail agreement | Baseline grid cell displays the same corrected $2,156 surplus |
| Keyboard grid navigation | ArrowRight moves from the $1.4M to $1.45M cell, with an accessible income/price/surplus label |
| Invalid grid step | A zero step displays an error and disables Apply without freezing the page |
| Calculation modal | Opens with dialog semantics and closes with Escape |
| Lower breakdown content | Scroll reaches tax/expense disclosures and break-even explanation on desktop |
| Add cash check | Opens and scrolls to the purchase-cash inputs |
| Enter $500K cash, $10K setup, $60K reserves | At 30% down and 2% closing costs, cash limits displayed price to $1,343,000; the $1.4M home is $18K short on cash |
| Reload | Income, goals, purchase cash, setup, and reserves restore |
| Compare a $1.3M home | Opens a what-if while retaining the $1.4M baseline |
| Use as my baseline | Explicitly adopts the scenario and removes the what-if banner |
| Mobile expense builder | Opens over assumptions; switching to Current and adding $100 to travel produces $4,700 total living costs |
| Expense propagation | Closing the builder and assumptions yields $7,416 surplus under the example income/loan assumptions |
| Mobile navigation | Grid opens the chosen scenario; Back to Explore returns to the grid |
| Zero wages for both earners | Budget shows $0 capacity without NaN |

Visual checks: desktop 1280 × 720, tablet 800 × 1000, phone 390 × 844, and narrow phone 320 × 740. No document-level horizontal overflow in the checked phone layouts. The grid intentionally scrolls horizontally on narrow screens; the first column remains sticky. Expense categories also scroll horizontally on phone. All result views scroll vertically.

Development testing caught and corrected a mixed context/provider export issue during hot reload. Context identity, provider, and consumer hook are now separate modules. Final browser verification includes a cold reload after the fixes.

## Scope and remaining modeling limits

This release protects entered savings amounts; it does not establish retirement readiness. It does not model variable-pay timing, tax itemization/credits, benefit-specific FICA exemptions, retirement contribution limits, or PMI. Sub-20% results remain visibly provisional. The cash check is optional and uses a percentage down payment; fixed-dollar down payments and named multi-year stress scenarios remain future work.

Example assumptions in the QA browser were restored after testing. Existing real saved assumptions on other browser origins are not replaced by the development-port checks.
