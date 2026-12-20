/** Format as currency string rounded to nearest dollar. */
export function fmtCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

/** One signed, whole-dollar amount for compact cash-flow comparisons. */
export function fmtSignedCurrency(value: number): string {
  const rounded = Math.round(value);
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${fmtCurrency(Math.abs(rounded))}`;
}

/** Format as currency with cents. */
export function fmtCurrencyExact(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

/** Magnitude for “above” / “short” labels. Keep meaningful sub-dollar gaps visible. */
export function fmtGap(value: number): string {
  const amount = Math.abs(value);
  return amount >= 0.005 && amount < 1 ? fmtCurrencyExact(amount) : fmtCurrency(amount);
}

/** Format as percent (0.2187 → "22%"). */
export function fmtPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}

/** Format as percent with 1 decimal (0.2187 → "21.9%"). */
export function fmtPercentExact(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}

/** Format a rate input as percent string (0.065 → "6.5%"). */
export function fmtRate(rate: number): string {
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }).format(rate * 100)}%`;
}

/** Format a dollar amount compactly ($310K / $1.4M). */
export function fmtCompactCurrency(amount: number): string {
  const sign = amount < 0 ? '−' : '';
  const value = Math.abs(amount);
  if (value >= 1_000_000) return `${sign}$${Number((value / 1_000_000).toFixed(3))}M`;
  if (value >= 1_000) return `${sign}$${Number((value / 1_000).toFixed(1))}K`;
  return `${sign}$${Math.round(value)}`;
}

/** Format large number with commas. */
export function fmtNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(Math.round(value));
}
export function fmtPriceCeiling(value: number) {
  return Number.isFinite(value) ? fmtCurrency(Math.floor(Math.max(0, value) / 1000) * 1000) : 'No modeled limit';
}
