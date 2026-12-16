// Display-only rounding. Data stays full precision everywhere else.
export const fx = (v: number, d = 2) => v.toFixed(d);
export const signed = (v: number, d = 2) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(d)}`;
export const int = (v: number) => v.toLocaleString("en-US");
export const pctRound = (v: number) => `${Math.round(v)}%`;

/** p-value in plain notation, e.g. 0.00029 */
export function pval(p: number): string {
  if (p < 0.0001) return p.toExponential(1);
  return p.toPrecision(2);
}

export function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}
