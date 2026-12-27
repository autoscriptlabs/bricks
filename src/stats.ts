/**
 * Small statistics helpers for reporting rates with intervals. Wilson score interval for a
 * binomial proportion; no dependency.
 */

export type Interval = { low: number; high: number };

export function wilsonInterval(successes: number, n: number, z = 1.96): Interval {
  if (n <= 0) return { low: 0, high: 1 };
  const p = successes / n;
  const denominator = 1 + (z * z) / n;
  const centre = p + (z * z) / (2 * n);
  const margin = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return {
    low: Math.max(0, (centre - margin) / denominator),
    high: Math.min(1, (centre + margin) / denominator),
  };
}

export function rateWithInterval(successes: number, n: number): { successes: number; n: number; rate: number; ci95: Interval } {
  return { successes, n, rate: n ? successes / n : 0, ci95: wilsonInterval(successes, n) };
}
