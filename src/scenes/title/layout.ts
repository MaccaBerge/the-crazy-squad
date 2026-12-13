/**
 * Lefts and widths in whole px for panels sharing `total` px in proportion to `weights` (the focused panel's is
 * bigger). Edges are rounded from the running sum, so the widths always add up to `total` exactly.
 */
export function panelLayout(total: number, weights: number[]): { x: number; w: number }[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  let run = 0;
  const edges = [0, ...weights.map((wt) => Math.round((total * (run += wt)) / sum))];
  return weights.map((_, i) => ({ x: edges[i], w: edges[i + 1] - edges[i] }));
}
