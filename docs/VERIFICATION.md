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
